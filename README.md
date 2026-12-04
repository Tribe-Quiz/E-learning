# Learning Platform

The project is split into a Django API in `backend/` and a React app in
`frontend/`. API endpoints will be mounted under `/api/`; the Django admin
site is not registered in the URL configuration.

## Backend setup

1. Create a PostgreSQL database and copy `backend/.env.example` to
   `backend/.env`:

   ```powershell
   Copy-Item backend\.env.example backend\.env
   ```

   Replace the `SECRET_KEY` placeholder and set the database URL and the
   `SUPER_ADMIN_*` values.
2. From the repository root, create and activate a virtual environment, then
   install the backend dependencies:

   ```powershell
   py -m venv backend\.venv
   .\backend\.venv\Scripts\Activate.ps1
   pip install -r backend\requirements.txt
   ```

3. Apply the migrations and create the initial super admin:

   ```powershell
   cd backend
   python manage.py migrate
   python manage.py create_super_admin
   ```

   The command requires `SUPER_ADMIN_NAME`, `SUPER_ADMIN_EMAIL`, and
   `SUPER_ADMIN_PASSWORD` in `backend/.env`; it refuses to create a second
   super admin.
4. Start the API with `python manage.py runserver`. Development CORS and CSRF
   trust default to `http://localhost:5173` and `http://127.0.0.1:5173`.

For production, set `DEBUG=False` and configure the public HTTPS origins in
`ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, and `CSRF_TRUSTED_ORIGINS`. Django
then enables HTTPS redirection and one-year HSTS by default. If TLS terminates
at a reverse proxy, set `SECURE_PROXY_SSL_HEADER_ENABLED=True` only when that
trusted proxy overwrites the incoming `X-Forwarded-Proto` header. Keep the
default `SECURE_HSTS_INCLUDE_SUBDOMAINS=False` unless every subdomain supports
HTTPS; enable preload only after confirming the domain meets browser preload
requirements.

### Authentication email

The authentication API is under `/api/auth/`. It uses Django sessions with
CSRF-protected requests; the Vite development server proxies `/api/` to Django.
Student accounts must verify their email before signing in, then wait for
admin approval. The development email backend can be set to Django's console
backend to print verification and reset links in the Django terminal. Render
Free blocks SMTP, so configure EmailJS through Django's server-side backend for
deployed email. The connected Gmail service is suitable only for testing and
very low volume; use a transactional provider for production.

Authentication screens include student sign-up, admin/student sign-in, email
verification and resend, invited-admin acceptance, password reset, and
account-status routes. The frontend uses the Okuhle Digital logo and blue,
purple, gold, and magenta palette from the supplied reference website.
Role-specific API access is checked by DRF permission classes on the server.

### Learning materials and S3/R2 uploads

Admins can create and manage learning materials at `/admin/materials`. The API
is mounted at `/api/admin/materials/`; it checks admin permissions on every
request. Files upload directly from the browser using short-lived signed
S3/R2 `PUT` URLs, with per-file progress, and are limited to 50 MB. Supported
files include videos, office documents, PDFs, text files, raster images, and
ZIP archives. The API verifies the selected file type before signing and checks
the uploaded object's actual type and size before saving its material record.
For videos, admins can trim with the timeline sliders and crop by dragging on
the preview; no timecodes or crop dimensions need to be entered. The original
and edited copy are saved as separate files. Editing uses browser
recording support and runs in real time, so long clips can take a while to
process. The original can still be uploaded if the browser cannot preview or
edit a particular video format. Admin material cards show the same inline
video, PDF, and image previews available on the student material detail page.

Set `AWS_STORAGE_BUCKET_NAME`, `AWS_ACCESS_KEY_ID`, and
`AWS_SECRET_ACCESS_KEY` in `backend/.env`. For Cloudflare R2, set
`AWS_S3_ENDPOINT_URL` to the account's R2 endpoint and use
`AWS_S3_REGION_NAME=auto`; for AWS S3, leave the endpoint blank and use the
bucket's region. Set `AWS_S3_DOWNLOAD_URL_TTL` to control the short lifetime
(in seconds, 300 by default) of preview and download links. The browser uploads
directly to the bucket, so configure its CORS policy to allow `PUT` requests
from `http://localhost:5173` and
`http://127.0.0.1:5173`, with the `Content-Type` request header. The example
environment file includes the storage settings.

### Student learning dashboard

Active students can view their assigned groups and filter the newest-first,
duplicate-free material list at `/student`. The detail page
`/student/materials/<id>` previews videos, PDFs, and images and offers a
download for every file. The API is under `/api/learning/student/`; material
lists, details, previews, and download-link requests all enforce the student's
current group membership server-side. Preview and download links are short-lived;
downloads use an attachment `Content-Disposition`. The dashboard refreshes its
group and material data every 10 seconds and when it regains focus, so removed
group materials are removed promptly.

### Admin group management

Admins can manage student groups at `/admin/groups`. The JSON API is mounted
under `/api/learning/groups/`: admins can list, create, rename, and delete
groups. Group lists include each group's student count; deleting a group with
assigned students returns HTTP 409 until those students are removed.

### Admin student management

Admins can review verified applications, assign groups, approve or reject
students, update group assignments for active students, and mark an active
student as rejected from `/admin/students`. Unverified accounts appear in a
separate read-only list. Approval requires at least one group and sends the
student their assigned group names by email. The admin navigation badge shows
the number of verified students awaiting approval. Students on `/waiting`
recheck their approval status every 15 seconds.

### Super-admin controls

Only the active super admin can use `/admin/admins` to invite admins, resend
48-hour single-use invitations, or revoke access. Revocation marks the account
as rejected and ends its sessions; admin-created materials are retained.
Invitations and revocations are recorded in `AuditLog`. The super admin can
change their email or password from `/admin/settings`; the current password is
required, and the change is applied only after confirming the emailed link.
Email changes are confirmed at the new address, while password-only changes
are confirmed at the current address.

## Frontend setup

```powershell
cd frontend
npm install
npm run dev
```

Run `npm run build` to type-check and create a production build.

## Production deployment: Render, Neon, Supabase Storage, and EmailJS

Use two Render services: a Django **Web Service** for the API and a **Static
Site** for the Vite frontend. Gunicorn runs Django; WhiteNoise serves Django's
collected static files. Render's static CDN serves the React build. Point
`DATABASE_URL` at Neon and keep the Supabase Storage bucket private.

### Render service settings

For the API Web Service, connect this repository and set its root directory to
`backend`. Use:

```text
Build command: pip install -r requirements.txt && python manage.py migrate --no-input && python manage.py collectstatic --no-input
Start command: gunicorn config.wsgi:application --bind 0.0.0.0:$PORT
```

The checked-in `backend/Procfile` contains the same start command. Running
migrations in the build command supports Render's Free plan, which has no Shell
or one-off jobs. Free web services sleep after inactivity and have ephemeral
local filesystems, so uploaded materials must use external object storage.

Create a separate Render Static Site with root directory `frontend`:

```text
Build command: npm ci && npm run build
Publish directory: dist
```

Set its build-time variable `VITE_API_BASE_URL` to the API's HTTPS origin,
without a trailing slash (for example `https://api.example.com`). Add a rewrite
from `/*` to `/index.html` with status `200` so React Router routes work on
direct navigation and refresh.

### Production environment variables

Set these on the Render API service. Replace example domains and values with
those shown by your Render, Neon, Supabase, and EmailJS dashboards.

| Variable | Production value |
|---|---|
| `SECRET_KEY` | Generate a unique Django secret; keep it private. |
| `DEBUG` | `False` |
| `ALLOWED_HOSTS` | API hostname(s), comma-separated, no scheme (for example `api.example.com,okuhelearning-api.onrender.com`). |
| `CORS_ALLOWED_ORIGINS` | Exact frontend origins with scheme (custom domain and/or Render `onrender.com` URL). |
| `CSRF_TRUSTED_ORIGINS` | Exact HTTPS frontend origins, comma-separated. |
| `SECURE_SSL_REDIRECT` | `True` |
| `SECURE_PROXY_SSL_HEADER_ENABLED` | `True` on Render, whose trusted proxy sets `X-Forwarded-Proto`. |
| `SECURE_HSTS_SECONDS` | `31536000` (one year). |
| `SECURE_HSTS_INCLUDE_SUBDOMAINS` | Leave `False` unless every subdomain supports HTTPS. |
| `DATABASE_URL` | Neon connection string with `sslmode=require`; treat as a secret. |
| `DB_CONN_MAX_AGE` | `60` |
| `FRONTEND_URL` | Frontend HTTPS origin; used in emailed links. |
| `VITE_API_BASE_URL` | API HTTPS origin; set as a build-time variable on the Render Static Site. |
| `AWS_STORAGE_BUCKET_NAME` | Private Supabase Storage bucket name. |
| `AWS_S3_REGION_NAME` | Supabase project region from its S3 settings. |
| `AWS_S3_ENDPOINT_URL` | `https://<project-ref>.storage.supabase.co/storage/v1/s3` |
| `AWS_ACCESS_KEY_ID` | Supabase S3 access key ID; keep it server-side. |
| `AWS_SECRET_ACCESS_KEY` | Matching Supabase S3 secret key; treat as a secret. |
| `AWS_S3_ADDRESSING_STYLE` | `path` |
| `AWS_S3_UPLOAD_URL_TTL` | `900` seconds. Uploads use signed `PUT` URLs. |
| `AWS_S3_DOWNLOAD_URL_TTL` | `600` seconds (10 minutes). |
| `EMAIL_BACKEND` | `accounts.email_backends.EmailJSBackend` for EmailJS; Render Free blocks outbound SMTP. |
| `EMAILJS_SERVICE_ID` | EmailJS service ID connected to the sending account. |
| `EMAILJS_TEMPLATE_ID` | EmailJS template ID; configure its dynamic fields as described below. |
| `EMAILJS_PUBLIC_KEY` | EmailJS public key. |
| `EMAILJS_PRIVATE_KEY` | EmailJS private key; treat as a secret and keep it only in Render. |
| `DEFAULT_FROM_EMAIL` | Django sender setting; the actual From address is configured by the EmailJS service/template. |
| `SUPER_ADMIN_NAME` | One-time management-command input; not needed by the running service afterward. |
| `SUPER_ADMIN_EMAIL` | One-time owner email; not needed by the running service afterward. |
| `SUPER_ADMIN_PASSWORD` | One-time secret for `create_super_admin`; remove it after the command succeeds. |

Production session and CSRF cookies use `SameSite=None; Secure` because the
frontend and API are on separate origins. Keep both services on HTTPS and list
the frontend origins in the CORS and CSRF allowlists above.

Render supplies `PORT`; do not set it manually. Set `VITE_API_BASE_URL` on the
Static Site to the API origin. The one-time `create_super_admin` command also
needs `SUPER_ADMIN_NAME`, `SUPER_ADMIN_EMAIL`, and `SUPER_ADMIN_PASSWORD`;
enter these as protected environment values immediately before running the
command, then remove `SUPER_ADMIN_PASSWORD` from the service environment.
Never put production credentials in Git or a committed `.env` file.

### Neon, storage, and deployment commands

1. Create a Neon project and copy its connection string from the dashboard.
   Use the SSL-enabled connection string and keep it in Render's
   `DATABASE_URL` environment variable. The app already uses `psycopg` and
   `django-environ`; no database password belongs in source control.
2. Create a **Free** Supabase project and a private Storage bucket. Free
   Storage provides 1 GB total and limits each file to 50 MB; the app enforces
   that limit before signing the upload URL. Free-plan usage is not billed, but
   quota overages can restrict service, and inactive projects can pause.
   Enable S3 access in Storage settings and copy the S3 endpoint, region, and
   server-side access keys into Render. The backend checks authorization before
   issuing short-lived signed URLs; do not expose these keys to the browser.
   Configure bucket CORS for the deployed frontend origin, methods `PUT`,
   `GET`, and `HEAD`, and headers `Content-Type` and `Range`. Expose `ETag`,
   `Accept-Ranges`, `Content-Range`, and `Content-Length` for browser previews.
3. For initial low-volume email testing, connect Gmail in EmailJS and create a
   template with `{{to_email}}` as **To Email**, `{{cc_email}}` as **Cc Email**,
   `{{bcc_email}}` as **Bcc Email**, `{{subject}}` as **Subject**, and
   `{{message_body}}` as the plain-text body. Set Render's `EMAIL_BACKEND` to
   `accounts.email_backends.EmailJSBackend`, then add `EMAILJS_SERVICE_ID`,
   `EMAILJS_TEMPLATE_ID`, `EMAILJS_PUBLIC_KEY`, and `EMAILJS_PRIVATE_KEY` as
   environment variables. EmailJS's free plan allows 200 requests per month
   and its API is limited to one request per second. Personal Gmail services
   are intended for development or very low volume; switch to a transactional
   provider such as Resend before relying on verification emails in production.
   Never put EmailJS keys in the frontend.
4. Deploy the API and Static Site. To create the initial super admin without
   Render Shell access, run the management command locally from `backend`,
   with the production database URL and one-time owner values set only in your
   local process environment:

   ```sh
   python manage.py create_super_admin
   ```

   Set `SECRET_KEY`, `DATABASE_URL`, `SUPER_ADMIN_NAME=Imvelaphitech`,
   `SUPER_ADMIN_EMAIL=imvelaphitech@gmail.com`, and a unique, strong
   `SUPER_ADMIN_PASSWORD` in the local process environment first. Never reuse
   the development password or commit these values. The command creates the
   single active, email-verified super admin; regular admins are invited later
   from that account. Clear the temporary environment variables afterwards.
5. Configure the API's `ALLOWED_HOSTS`, CORS/CSRF origin variables, and
   `FRONTEND_URL` to match the deployed service URLs, then redeploy. Confirm
   that the frontend's build-time `VITE_API_BASE_URL` points to the API.

### Custom domain and sender verification

Add separate custom domains in Render for the frontend (for example
`learn.example.com`) and API (for example `api.example.com`). Render displays
the required DNS CNAME or apex records in each service's Settings page. Add
those records at your DNS provider, remove conflicting records, and wait for
Render to verify the domain and issue its managed HTTPS certificate. Keep
HTTPS redirects enabled; update `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`,
`CSRF_TRUSTED_ORIGINS`, and `FRONTEND_URL` with the final HTTPS hostnames.
Custom domains are optional: Render provides HTTPS service URLs ending in
`onrender.com`.

For production transactional email, add and verify the sender domain with the
selected email provider. Copy the exact DNS records supplied by that provider
into the domain's authoritative DNS provider; do not guess or reuse another
domain's values. Keep a single SPF record for the domain, merging provider
includes with any existing SPF policy. Add a DMARC TXT record at `_dmarc`
(start with `p=none` and a reporting address), verify SPF/DKIM, then gradually
tighten DMARC after monitoring reports.
