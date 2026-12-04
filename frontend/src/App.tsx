import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import { useAuth } from './auth/useAuth'
import {
  apiRequest,
  ApiError,
  post,
  resourceRequest,
  type AuthUser,
} from './auth/api'
import VideoUploadEditor from './VideoUploadEditor'

function Brand() {
  return (
    <Link
      to="/"
      aria-label="Okuhle Digital home"
      className="brand-lockup"
    >
      <img
        className="brand-logo"
        src="/okuhle-digital-logo.png"
        alt=""
      />
    </Link>
  )
}

function AuthLayout({
  children,
  eyebrow = 'A place to grow',
}: {
  children: ReactNode
  eyebrow?: string
}) {
  return (
    <main className="auth-page">
      <div className="auth-frame">
        <section className="auth-aside">
          <Brand />
          <div className="aside-copy">
            <span className="eyebrow">{eyebrow}</span>
            <h1>Learning that moves you forward.</h1>
            <p>
              Your next idea, new skill, and big opportunity starts right here.
            </p>
          </div>
          <div className="aside-note">
            <span className="note-dot" />
            A brighter way to learn, together.
          </div>
          <div aria-hidden="true" className="aside-orbit orbit-one" />
          <div aria-hidden="true" className="aside-orbit orbit-two" />
        </section>
        <section className="auth-content">
          <div className="mobile-brand">
            <Brand />
          </div>
          {children}
          <p className="auth-footnote">
            By continuing, you agree to use your account responsibly.
          </p>
        </section>
      </div>
    </main>
  )
}

function Field({
  label,
  type = 'text',
  value,
  onChange,
  autoComplete,
  required = true,
  minLength,
}: {
  label: string
  type?: string
  value: string
  onChange: (value: string) => void
  autoComplete?: string
  required?: boolean
  minLength?: number
}) {
  const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const isPassword = type === 'password'

  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <div
        className={`form-field-control${isPassword ? ' has-password-toggle' : ''}`}
      >
        <input
          id={id}
          type={isPassword && passwordVisible ? 'text' : type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          required={required}
          minLength={minLength}
        />
        {isPassword && (
          <button
            aria-label={passwordVisible ? 'Hide password' : 'Show password'}
            aria-pressed={passwordVisible}
            className="password-visibility-toggle"
            onClick={() => setPasswordVisible((visible) => !visible)}
            type="button"
          >
            <svg
              aria-hidden="true"
              fill="none"
              height="20"
              viewBox="0 0 24 24"
              width="20"
            >
              {passwordVisible ? (
                <>
                  <path
                    d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A11 11 0 0 1 12 4.5c5.5 0 9 5.5 9 5.5a15.8 15.8 0 0 1-3.1 3.7M6.6 6.6A15.8 15.8 0 0 0 3 10s3.5 5.5 9 5.5c.8 0 1.6-.1 2.4-.3"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.8"
                  />
                </>
              ) : (
                <>
                  <path
                    d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"
                    stroke="currentColor"
                    strokeLinejoin="round"
                    strokeWidth="1.8"
                  />
                  <circle
                    cx="12"
                    cy="12"
                    r="3"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  />
                </>
              )}
            </svg>
          </button>
        )}
      </div>
    </div>
  )
}

function Message({ children, kind = 'error' }: { children: ReactNode; kind?: 'error' | 'success' }) {
  return (
    <p className={`form-message ${kind}`} role="status" aria-live="polite">
      {children}
    </p>
  )
}

function usePendingApprovalCount(enabled = true) {
  const [count, setCount] = useState<number | null>(null)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (!enabled) return
    try {
      const result = await resourceRequest<{ pending_count: number }>(
        'learning/students/pending-count/',
      )
      setCount(result.pending_count)
      setError('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load pending count.')
    }
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    let active = true
    resourceRequest<{ pending_count: number }>('learning/students/pending-count/')
      .then((result) => {
        if (active) setCount(result.pending_count)
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(caught instanceof Error ? caught.message : 'Could not load pending count.')
        }
      })
    return () => {
      active = false
    }
  }, [enabled])

  return { count, error, refresh }
}

function AdminNavigation({
  pendingCount,
  countError,
  isSuperAdmin,
  onSignOut,
}: {
  pendingCount: number | null
  countError: string
  isSuperAdmin: boolean
  onSignOut: () => void
}) {
  return (
    <nav className="admin-navigation" aria-label="Admin navigation">
      <Link className="text-button" to="/admin">Admin home</Link>
      <Link className="text-button" to="/admin/students">
        Students
        <span
          aria-label={
            pendingCount === null
              ? 'Pending approval count loading'
              : `${pendingCount} students pending approval`
          }
          className="pending-count-badge"
        >
          {pendingCount ?? '…'}
        </span>
      </Link>
      <Link className="text-button" to="/admin/groups">Groups</Link>
      <Link className="text-button" to="/admin/materials">Materials</Link>
      {isSuperAdmin && (
        <>
          <Link className="text-button" to="/admin/admins">Admins</Link>
          <Link className="text-button" to="/admin/settings">My account</Link>
        </>
      )}
      <button className="text-button" type="button" onClick={onSignOut}>Sign out</button>
      {countError && <span className="admin-count-error" role="status">{countError}</span>}
    </nav>
  )
}

function LoadingPage() {
  return (
    <main className="loading-page" role="status">
      <span className="loading-mark" aria-hidden="true" />
      <span>Loading your learning space…</span>
    </main>
  )
}

function destinationFor(user: AuthUser): string {
  if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN') return '/admin'
  if (user.status === 'ACTIVE') return '/student'
  if (user.status === 'PENDING_APPROVAL') return '/waiting'
  if (user.status === 'UNVERIFIED') return '/verify-email'
  if (user.status === 'REJECTED') return '/declined'
  return '/login'
}

function IntroSplash() {
  return (
    <main className="intro-page">
      <section className="intro-panel">
        <Brand />
        <div className="intro-copy">
          <span className="eyebrow">Welcome back</span>
          <h1>Learning that moves you forward.</h1>
          <p>
            Your next idea, new skill, and big opportunity starts right here.
          </p>
          <div className="intro-actions intro-role-actions">
            <Link
              className="primary-button"
              to="/login?account=STUDENT"
            >
              Student sign in
            </Link>
            <Link
              className="secondary-button"
              to="/login?account=ADMIN"
            >
              Admin sign in
            </Link>
          </div>
          <Link className="primary-button intro-sign-in-mobile" to="/login">
            Sign in
          </Link>
        </div>
        <p className="intro-tagline">A brighter way to learn, together.</p>
      </section>
    </main>
  )
}

function HomeRedirect() {
  return <IntroSplash />
}

function ProtectedRoute({
  children,
  allow,
}: {
  children: ReactNode
  allow: (user: AuthUser) => boolean
}) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <LoadingPage />
  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    )
  }
  if (!allow(user)) return <Navigate to={destinationFor(user)} replace />
  return <>{children}</>
}

function LoginPage() {
  const [searchParams] = useSearchParams()
  const [accountType, setAccountType] = useState<'ADMIN' | 'STUDENT'>(() =>
    searchParams.get('account')?.toUpperCase() === 'ADMIN' ? 'ADMIN' : 'STUDENT',
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { setUser, authError } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const result = await post<{ user: AuthUser }>('login/', {
        email,
        password,
        account_type: accountType,
      })
      setUser(result.user)
      sessionStorage.removeItem('verificationEmail')
      const requestedPath = (
        location.state as { from?: string } | null
      )?.from
      const destination =
        requestedPath?.startsWith('/') && !requestedPath.startsWith('//')
          ? requestedPath
          : destinationFor(result.user)
      navigate(destination, { replace: true })
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'email_not_verified') {
        sessionStorage.setItem('verificationEmail', email)
        setError(`${caught.message} Resend a verification link.`)
      } else {
        setError(caught instanceof Error ? caught.message : 'Sign in failed.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout eyebrow="Welcome back">
      <div className="form-heading">
        <span className="eyebrow">YOUR LEARNING SPACE</span>
        <h2>Sign in</h2>
        <p>Choose your account type to continue.</p>
      </div>
      <div className="account-tabs" role="tablist" aria-label="Account type">
        {(['STUDENT', 'ADMIN'] as const).map((type) => (
          <button
            key={type}
            className={accountType === type ? 'active' : ''}
            type="button"
            role="tab"
            aria-selected={accountType === type}
            onClick={() => {
              setAccountType(type)
              setError('')
            }}
          >
            {type === 'ADMIN' ? 'Admin' : 'Student'}
          </button>
        ))}
      </div>
      {authError && <Message>{authError}</Message>}
      {error && (
        <Message>
          {error}
          {error.includes('Resend') && (
            <>
              {' '}
              <Link to="/verify-email">Resend it now</Link>
            </>
          )}
        </Message>
      )}
      <form className="auth-form" onSubmit={submit}>
        <Field
          label="Email address"
          type="email"
          value={email}
          onChange={setEmail}
          autoComplete="email"
        />
        <Field
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />
        <div className="form-options">
          <span />
          <Link to="/password-reset">Forgot password?</Link>
        </div>
        <button className="primary-button" disabled={busy} type="submit">
          {busy ? 'Signing in…' : `Sign in as ${accountType === 'ADMIN' ? 'admin' : 'student'}`}
        </button>
      </form>
      <p
        className={`form-switch${accountType === 'ADMIN' ? ' form-switch-hidden' : ''}`}
        aria-hidden={accountType === 'ADMIN'}
      >
        New to Okuhle Digital? <Link to="/signup">Create a student account</Link>
      </p>
    </AuthLayout>
  )
}

function SignupPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await post('signup/', { name, email, password })
      sessionStorage.setItem('verificationEmail', email)
      navigate('/check-email', { state: { email } })
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 503) {
        sessionStorage.setItem('verificationEmail', email)
        navigate('/check-email', {
          state: {
            email,
            error: 'Your account was created, but the email could not be sent. Try resending below.',
          },
        })
      } else {
        setError(caught instanceof Error ? caught.message : 'Sign up failed.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout eyebrow="Start your journey">
      <div className="form-heading">
        <span className="eyebrow">STUDENT SIGN UP</span>
        <h2>Create your account</h2>
        <p>Sign up to access learning materials shared with your groups.</p>
      </div>
      {error && <Message>{error}</Message>}
      <form className="auth-form" onSubmit={submit}>
        <Field label="Full name" value={name} onChange={setName} autoComplete="name" />
        <Field
          label="Email address"
          type="email"
          value={email}
          onChange={setEmail}
          autoComplete="email"
        />
        <Field
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          minLength={8}
        />
        <p className="field-hint">Use at least 8 characters and choose a strong password.</p>
        <button className="primary-button" disabled={busy} type="submit">
          {busy ? 'Creating account…' : 'Create student account'}
        </button>
      </form>
      <p className="form-switch">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </AuthLayout>
  )
}

function CheckEmailPage() {
  const location = useLocation()
  const initialState = location.state as { email?: string; error?: string } | null
  const initialEmail =
    initialState?.email ??
    sessionStorage.getItem('verificationEmail') ??
    ''
  const [email, setEmail] = useState(initialEmail)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(initialState?.error ?? '')
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await post<{ detail: string }>('resend-verification/', { email })
      setMessage(result.detail)
      setCooldown(30)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not resend the link.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout eyebrow="One quick step">
      <div className="form-heading">
        <span className="success-icon" aria-hidden="true">✉</span>
        <span className="eyebrow">CHECK YOUR EMAIL</span>
        <h2>Verify your address</h2>
        <p>
          We sent a verification link to your inbox. Verify your email before
          signing in.
        </p>
      </div>
      {message && <Message kind="success">{message}</Message>}
      {error && <Message>{error}</Message>}
      <form className="auth-form" onSubmit={resend}>
        <Field
          label="Email address"
          type="email"
          value={email}
          onChange={setEmail}
          autoComplete="email"
        />
        <button className="secondary-button" disabled={busy || cooldown > 0} type="submit">
          {busy
            ? 'Sending…'
            : cooldown > 0
              ? `Resend available in ${cooldown}s`
              : 'Resend verification email'}
        </button>
      </form>
      <p className="form-switch">
        <Link to="/login">Return to sign in</Link>
      </p>
    </AuthLayout>
  )
}

function VerifyEmailPage() {
  const [params] = useSearchParams()
  const token = params.get('token')
  const [email, setEmail] = useState(
    () => sessionStorage.getItem('verificationEmail') ?? '',
  )
  const [state, setState] = useState<'working' | 'success' | 'error' | 'resend'>(
    token ? 'working' : 'resend',
  )
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const started = useRef(false)

  useEffect(() => {
    if (!token || started.current) return
    started.current = true
    post<{ detail: string }>('verify-email/', { token })
      .then((result) => {
        setMessage(result.detail)
        setState('success')
      })
      .catch((caught: unknown) => {
        setMessage(caught instanceof Error ? caught.message : 'Verification failed.')
        setState('error')
      })
  }, [token])

  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const result = await post<{ detail: string }>('resend-verification/', { email })
      setMessage(result.detail)
      setState('resend')
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : 'Could not resend the link.')
    } finally {
      setBusy(false)
    }
  }

  if (state === 'working') {
    return (
      <AuthLayout eyebrow="Confirming your email">
        <div className="form-heading">
          <span className="eyebrow">EMAIL VERIFICATION</span>
          <h2>Verifying your address…</h2>
          <p>Please keep this page open for a moment.</p>
        </div>
      </AuthLayout>
    )
  }

  if (state === 'success') {
    return (
      <AuthLayout eyebrow="You’re all set">
        <div className="form-heading">
          <span className="success-icon" aria-hidden="true">✓</span>
          <span className="eyebrow">EMAIL VERIFIED</span>
          <h2>Email verified</h2>
          <p>Email verified. Your account is waiting for admin approval.</p>
        </div>
        <Link className="primary-button button-link" to="/login">
          Continue to sign in
        </Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout eyebrow="Almost there">
      <div className="form-heading">
        <span className="eyebrow">EMAIL VERIFICATION</span>
        <h2>{state === 'error' ? 'This link needs attention' : 'Check your email'}</h2>
        <p>{message || 'Enter your email and we’ll send another verification link.'}</p>
      </div>
      {state === 'error' && <Message>{message}</Message>}
      {state === 'resend' && (
        <form className="auth-form" onSubmit={resend}>
          <Field
            label="Email address"
            type="email"
            value={email}
            onChange={setEmail}
            autoComplete="email"
          />
          <button className="primary-button" disabled={busy} type="submit">
            {busy ? 'Sending…' : 'Resend verification link'}
          </button>
        </form>
      )}
      <p className="form-switch"><Link to="/login">Return to sign in</Link></p>
    </AuthLayout>
  )
}

function AcceptInvitePage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [error, setError] = useState(
    token ? '' : 'This invitation link is missing its token.',
  )
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await post<{ detail: string }>('accept-invite/', {
        token,
        password,
      })
      setMessage(result.detail)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not accept invitation.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout eyebrow="Your team is waiting">
      <div className="form-heading">
        <span className="eyebrow">ADMIN INVITATION</span>
        <h2>{message ? 'Invitation accepted' : 'Set your password'}</h2>
        <p>{message || 'Choose a secure password to activate your admin account.'}</p>
      </div>
      {error && <Message>{error}</Message>}
      {!message && (
        <form className="auth-form" onSubmit={submit}>
          <Field
            label="New password"
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            minLength={8}
          />
          <button className="primary-button" disabled={busy || !token} type="submit">
            {busy ? 'Activating account…' : 'Accept invitation'}
          </button>
        </form>
      )}
      {message && <Link className="primary-button button-link" to="/login">Sign in</Link>}
    </AuthLayout>
  )
}

function PasswordResetPage() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await post<{ detail: string }>('password-reset/', { email })
      setMessage(result.detail)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not request a reset.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout eyebrow="Account recovery">
      <div className="form-heading">
        <span className="eyebrow">PASSWORD RESET</span>
        <h2>Forgot your password?</h2>
        <p>Enter your account email and we’ll send a reset link if it exists.</p>
      </div>
      {message && <Message kind="success">{message}</Message>}
      {error && <Message>{error}</Message>}
      <form className="auth-form" onSubmit={submit}>
        <Field
          label="Email address"
          type="email"
          value={email}
          onChange={setEmail}
          autoComplete="email"
        />
        <button className="primary-button" disabled={busy} type="submit">
          {busy ? 'Sending…' : 'Send reset link'}
        </button>
      </form>
      <p className="form-switch"><Link to="/login">Return to sign in</Link></p>
    </AuthLayout>
  )
}

function PasswordResetConfirmPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState(
    token ? '' : 'This password reset link is missing its token.',
  )
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await post<{ detail: string }>('password-reset/confirm/', {
        token,
        password,
      })
      setMessage(result.detail)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not reset password.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout eyebrow="Choose a new password">
      <div className="form-heading">
        <span className="eyebrow">PASSWORD RESET</span>
        <h2>{message ? 'Password updated' : 'Set a new password'}</h2>
        <p>{message || 'Choose a secure password for your account.'}</p>
      </div>
      {error && <Message>{error}</Message>}
      {!message && (
        <form className="auth-form" onSubmit={submit}>
          <Field
            label="New password"
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            minLength={8}
          />
          <button className="primary-button" disabled={busy || !token} type="submit">
            {busy ? 'Saving…' : 'Reset password'}
          </button>
        </form>
      )}
      {message && <Link className="primary-button button-link" to="/login">Sign in</Link>}
    </AuthLayout>
  )
}

function StatusPage({
  heading,
  detail,
  pollForApproval = false,
}: {
  heading: string
  detail: string
  pollForApproval?: boolean
}) {
  const { user, logout, refresh } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [accessMessage, setAccessMessage] = useState('')
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN'
  const pendingApproval = usePendingApprovalCount(isAdmin)

  useEffect(() => {
    if (!user) return
    const endpoint =
      user.role === 'SUPER_ADMIN'
        ? 'super-admin/'
        : user.role === 'ADMIN'
          ? 'admin/'
          : user.status === 'ACTIVE'
            ? 'student/'
            : null
    if (!endpoint) return
    apiRequest<{ user: AuthUser }>(endpoint)
      .then(() => setAccessMessage(''))
      .catch((caught: unknown) => {
        setAccessMessage(
          caught instanceof Error
            ? caught.message
            : 'Your account could not access this area.',
        )
      })
  }, [user])

  useEffect(() => {
    if (!pollForApproval || user?.status !== 'PENDING_APPROVAL') return
    let active = true
    let checking = false
    const checkApproval = async () => {
      if (checking) return
      checking = true
      try {
        const latestUser = await refresh()
        if (active) setError('')
        if (active && latestUser?.status === 'ACTIVE') {
          navigate('/student', { replace: true })
        }
      } catch (caught) {
        if (active) {
          setError(
            caught instanceof Error
              ? `Could not check your approval status: ${caught.message}`
              : 'Could not check your approval status.',
          )
        }
      } finally {
        checking = false
      }
    }
    const timer = window.setInterval(() => void checkApproval(), 15_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [navigate, pollForApproval, refresh, user?.status])

  async function signOut() {
    try {
      await logout()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not sign out.')
    }
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Brand />
        {isAdmin ? (
          <AdminNavigation
            pendingCount={pendingApproval.count}
            countError={pendingApproval.error}
            isSuperAdmin={user?.role === 'SUPER_ADMIN'}
            onSignOut={signOut}
          />
        ) : (
          <button className="text-button" type="button" onClick={signOut}>Sign out</button>
        )}
      </header>
      <section className="dashboard-card">
        <span className="success-icon" aria-hidden="true">✓</span>
        <span className="eyebrow">Okuhle Digital</span>
        <h1>{heading}</h1>
        <p>{detail}</p>
        {user && <p className="dashboard-user">{user.name} · {user.email}</p>}
        {accessMessage && <Message>{accessMessage}</Message>}
        {error && <Message>{error}</Message>}
        {isAdmin && (
          <>
            <Link className="primary-button button-link" to="/admin/students">
              Manage students
            </Link>
            <Link className="secondary-button button-link" to="/admin/groups">
              Manage student groups
            </Link>
            <Link className="secondary-button button-link" to="/admin/materials">
              Manage learning materials
            </Link>
          </>
        )}
        {user?.role === 'SUPER_ADMIN' && (
          <>
            <Link className="primary-button button-link" to="/admin/admins">
              Manage admins
            </Link>
            <Link className="secondary-button button-link" to="/admin/settings">
              Change my email or password
            </Link>
          </>
        )}
      </section>
    </main>
  )
}

type StudentGroup = {
  id: number
  name: string
  created_at: string
  student_count: number
}

function AdminGroupsPage() {
  const { logout, user } = useAuth()
  const pendingApproval = usePendingApprovalCount()
  const [groups, setGroups] = useState<StudentGroup[]>([])
  const [name, setName] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editingName, setEditingName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadGroups = useCallback(async () => {
    try {
      const result = await resourceRequest<StudentGroup[]>('learning/groups/')
      setGroups(result)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load groups.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    resourceRequest<StudentGroup[]>('learning/groups/')
      .then((result) => {
        if (active) setGroups(result)
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(caught instanceof Error ? caught.message : 'Could not load groups.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await resourceRequest<StudentGroup>('learning/groups/', {
        method: 'POST',
        body: JSON.stringify({ name }),
      })
      setName('')
      setNotice('Group created.')
      await loadGroups()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create group.')
    } finally {
      setSaving(false)
    }
  }

  async function renameGroup(event: FormEvent<HTMLFormElement>, groupId: number) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await resourceRequest<StudentGroup>(`learning/groups/${groupId}/`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editingName }),
      })
      setEditingId(null)
      setEditingName('')
      setNotice('Group renamed.')
      await loadGroups()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not rename group.')
    } finally {
      setSaving(false)
    }
  }

  async function deleteGroup(group: StudentGroup) {
    if (!window.confirm(`Delete the group "${group.name}"?`)) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await resourceRequest<void>(`learning/groups/${group.id}/`, {
        method: 'DELETE',
      })
      setNotice(`"${group.name}" was deleted.`)
      await loadGroups()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete group.')
    } finally {
      setSaving(false)
    }
  }

  async function signOut() {
    try {
      await logout()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not sign out.')
    }
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Brand />
        <AdminNavigation
          pendingCount={pendingApproval.count}
          countError={pendingApproval.error}
          isSuperAdmin={user?.role === 'SUPER_ADMIN'}
          onSignOut={signOut}
        />
      </header>
      <section className="groups-content">
        <div className="groups-heading">
          <span className="eyebrow">ADMIN TOOLS</span>
          <h1>Student groups</h1>
          <p>Create groups and organize which students can access learning materials.</p>
        </div>
        <form className="group-create" onSubmit={createGroup}>
          <Field
            label="New group name"
            value={name}
            onChange={setName}
            autoComplete="off"
          />
          <button className="primary-button" disabled={saving} type="submit">
            {saving ? 'Saving…' : 'Create group'}
          </button>
        </form>
        {error && <Message>{error}</Message>}
        {notice && <Message kind="success">{notice}</Message>}
        <div className="group-list-heading">
          <h2>All groups</h2>
          <span>{groups.length} {groups.length === 1 ? 'group' : 'groups'}</span>
        </div>
        {loading ? (
          <p className="groups-empty" role="status">Loading groups…</p>
        ) : groups.length === 0 ? (
          <p className="groups-empty">No groups yet. Create your first group above.</p>
        ) : (
          <ul className="group-list">
            {groups.map((group) => (
              <li className="group-row" key={group.id}>
                {editingId === group.id ? (
                  <form
                    className="group-edit"
                    onSubmit={(event) => renameGroup(event, group.id)}
                  >
                    <Field
                      label={`Rename ${group.name}`}
                      value={editingName}
                      onChange={setEditingName}
                      autoComplete="off"
                    />
                    <div className="group-actions">
                      <button className="primary-button compact-button" disabled={saving} type="submit">
                        Save
                      </button>
                      <button
                        className="text-button"
                        disabled={saving}
                        onClick={() => setEditingId(null)}
                        type="button"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="group-details">
                      <h3>{group.name}</h3>
                      <span className="group-count">
                        {group.student_count} {group.student_count === 1 ? 'student' : 'students'}
                      </span>
                    </div>
                    <div className="group-actions">
                      <button
                        className="text-button"
                        disabled={saving}
                        onClick={() => {
                          setEditingId(group.id)
                          setEditingName(group.name)
                          setError('')
                          setNotice('')
                        }}
                        type="button"
                      >
                        Rename
                      </button>
                      <button
                        aria-label={`Delete ${group.name}`}
                        className="danger-button"
                        disabled={saving}
                        onClick={() => void deleteGroup(group)}
                        type="button"
                      >
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}

type StudentGroupOption = {
  id: number
  name: string
}

type MaterialFile = {
  id: number
  file_name: string
  file_type: string
  size_bytes: number
}

type LearningMaterial = {
  id: number
  title: string
  description: string
  kind: 'VIDEO' | 'DOCUMENT' | 'ASSIGNMENT' | 'OTHER'
  created_at: string
  files: MaterialFile[]
  groups: StudentGroupOption[]
}

type MaterialUploadDraft = {
  file_key: string
  file_name: string
  file_type: string
  size_bytes: number
}

type SignedMaterialUpload = MaterialUploadDraft & {
  upload_url: string
  upload_method: 'PUT'
  upload_headers: Record<string, string>
}

type FileUploadProgress = {
  fileName: string
  progress: number
  status: string
}

const MATERIAL_FILE_ACCEPT =
  '.mp4,.mov,.webm,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.jpg,.jpeg,.png,.gif,.webp,.bmp,.tif,.tiff,.zip'
const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024

function isVideoFile(file: File): boolean {
  return file.type.startsWith('video/') || /\.(mp4|mov|webm)$/i.test(file.name)
}

function expandEditedFiles(files: File[], editedFiles: Map<File, File>): File[] {
  return files.flatMap((file) => {
    const editedFile = editedFiles.get(file)
    return editedFile ? [file, editedFile] : [file]
  })
}

function updateEditedVideo(
  current: Map<File, File>,
  source: File,
  edited: File | null,
): Map<File, File> {
  const updated = new Map(current)
  if (edited) {
    updated.set(source, edited)
  } else {
    updated.delete(source)
  }
  return updated
}

function formatFileSize(sizeBytes: number): string {
  if (sizeBytes < 1024) return `${sizeBytes} B`
  const units = ['KB', 'MB', 'GB']
  let size = sizeBytes
  let unitIndex = -1
  do {
    size /= 1024
    unitIndex += 1
  } while (size >= 1024 && unitIndex < units.length - 1)
  return `${size.toFixed(1)} ${units[unitIndex]}`
}

function uploadToStorage(
  file: File,
  signedUpload: SignedMaterialUpload,
  onProgress: (progress: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open(signedUpload.upload_method, signedUpload.upload_url)
    Object.entries(signedUpload.upload_headers).forEach(([name, value]) => {
      request.setRequestHeader(name, value)
    })
    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100))
      }
    })
    request.addEventListener('load', () => {
      if (request.status >= 200 && request.status < 300) {
        resolve()
      } else {
        reject(
          new Error(
            `Storage upload failed (${request.status}). Check the storage bucket CORS settings and try again.`,
          ),
        )
      }
    })
    request.addEventListener('error', () => {
      reject(
        new Error(
          'Could not reach file storage. Check the storage bucket CORS settings and your connection.',
        ),
      )
    })
    request.addEventListener('abort', () => {
      reject(new Error('The file upload was cancelled.'))
    })
    request.send(file)
  })
}

function materialKindLabel(kind: LearningMaterial['kind']): string {
  return {
    VIDEO: 'Video',
    DOCUMENT: 'Document',
    ASSIGNMENT: 'Assignment',
    OTHER: 'Other',
  }[kind]
}

function useMaterialUpload(
  updateProgress: (index: number, progress: number, status: string) => void,
) {
  return async (
    files: File[],
    indexOffset = 0,
  ): Promise<MaterialUploadDraft[]> => {
    const uploads: MaterialUploadDraft[] = []
    for (const [index, file] of files.entries()) {
      const progressIndex = index + indexOffset
      updateProgress(progressIndex, 0, 'Requesting upload URL')
      const signedUpload = await resourceRequest<SignedMaterialUpload>(
        'admin/materials/uploads/sign/',
        {
          method: 'POST',
          body: JSON.stringify({
            file_name: file.name,
            file_type: file.type,
            size_bytes: file.size,
          }),
        },
      )
      updateProgress(progressIndex, 0, 'Uploading')
      await uploadToStorage(file, signedUpload, (progress) => {
        updateProgress(progressIndex, progress, 'Uploading')
      })
      updateProgress(progressIndex, 100, 'Uploaded')
      uploads.push({
        file_key: signedUpload.file_key,
        file_name: signedUpload.file_name,
        file_type: signedUpload.file_type,
        size_bytes: signedUpload.size_bytes,
      })
    }
    return uploads
  }
}

function AdminMaterialCard({
  material,
  groups,
  onChanged,
  report,
}: {
  material: LearningMaterial
  groups: StudentGroupOption[]
  onChanged: () => Promise<void>
  report: (message: string, kind?: 'error' | 'success') => void
}) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(material.title)
  const [description, setDescription] = useState(material.description)
  const [selectedGroups, setSelectedGroups] = useState(
    material.groups.map((group) => group.id),
  )
  const [filesToAdd, setFilesToAdd] = useState<File[]>([])
  const [editedFilesToAdd, setEditedFilesToAdd] = useState<Map<File, File>>(
    () => new Map(),
  )
  const [fileProgress, setFileProgress] = useState<FileUploadProgress[]>([])
  const [working, setWorking] = useState(false)
  const [videoEditing, setVideoEditing] = useState(false)
  const [previewUrls, setPreviewUrls] = useState<Record<number, PreviewUrl>>({})
  const previewUrlsRef = useRef<Record<number, PreviewUrl>>({})
  const [previewError, setPreviewError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const updateProgress = useCallback(
    (index: number, progress: number, statusText: string) => {
      setFileProgress((current) =>
        current.map((item, itemIndex) =>
          itemIndex === index
            ? { ...item, progress, status: statusText }
            : item,
        ),
      )
    },
    [],
  )
  const uploadFiles = useMaterialUpload(updateProgress)
  const filesToUpload = expandEditedFiles(filesToAdd, editedFilesToAdd)

  useEffect(() => {
    let active = true
    let checking = false

    const refreshPreviews = async () => {
      if (checking) return
      checking = true
      try {
        const previewsToSign = material.files.filter((file) => {
          if (!previewKind(file)) return false
          const current = previewUrlsRef.current[file.id]
          return !current || current.expiresAt < Date.now() + 30_000
        })
        const newUrls = await Promise.all(
          previewsToSign.map(async (file) => {
            const result = await resourceRequest<{ url: string; expires_in: number }>(
              `admin/materials/${material.id}/files/${file.id}/preview/`,
            )
            return [
              file.id,
              {
                url: result.url,
                expiresAt: Date.now() + result.expires_in * 1000,
              },
            ] as const
          }),
        )
        if (!active) return
        const availableIds = new Set(material.files.map((file) => file.id))
        const currentUrls = Object.fromEntries(
          Object.entries(previewUrlsRef.current).filter(([id]) =>
            availableIds.has(Number(id)),
          ),
        )
        const nextUrls = {
          ...currentUrls,
          ...Object.fromEntries(newUrls),
        }
        previewUrlsRef.current = nextUrls
        setPreviewUrls(nextUrls)
        setPreviewError('')
      } catch (caught) {
        if (active) {
          setPreviewError(
            caught instanceof Error
              ? caught.message
              : 'Could not load a material preview.',
          )
        }
      } finally {
        checking = false
      }
    }

    void refreshPreviews()
    const timer = window.setInterval(() => void refreshPreviews(), 60_000)
    window.addEventListener('focus', refreshPreviews)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshPreviews)
    }
  }, [material.files, material.id])

  async function reportAndRefresh(message: string) {
    try {
      await onChanged()
      report(message, 'success')
    } catch (caught) {
      report(
        `${message} The change succeeded, but the list could not be refreshed: ` +
          (caught instanceof Error ? caught.message : 'unknown error'),
      )
    }
  }

  async function saveMaterial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setWorking(true)
    report('')
    try {
      await resourceRequest<LearningMaterial>(
        `admin/materials/${material.id}/`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            title,
            description,
            groups: selectedGroups,
          }),
        },
      )
      setEditing(false)
      await reportAndRefresh('Material details updated.')
    } catch (caught) {
      report(caught instanceof Error ? caught.message : 'Could not update material.')
    } finally {
      setWorking(false)
    }
  }

  async function addFiles() {
    if (videoEditing) {
      report('Wait for video editing to finish before uploading.')
      return
    }
    if (filesToUpload.length === 0) {
      report('Choose at least one file to upload.')
      return
    }
    if (filesToUpload.some((file) => file.size > MAX_FILE_SIZE_BYTES)) {
      report('Each file must be 50 MB or smaller.')
      return
    }
    setWorking(true)
    report('')
    setFileProgress(
      filesToUpload.map((file) => ({
        fileName: file.name,
        progress: 0,
        status: 'Waiting',
      })),
    )
    let attachedFile = false
    try {
      for (const [index, file] of filesToUpload.entries()) {
        const [upload] = await uploadFiles([file], index)
        await resourceRequest<MaterialFile>(
          `admin/materials/${material.id}/files/`,
          {
            method: 'POST',
            body: JSON.stringify(upload),
          },
        )
        attachedFile = true
        updateProgress(index, 100, 'Added')
      }
      setFilesToAdd([])
      setEditedFilesToAdd(new Map())
      if (fileInput.current) fileInput.current.value = ''
      await reportAndRefresh('Files added to the material.')
    } catch (caught) {
      let message = caught instanceof Error ? caught.message : 'Could not add files.'
      if (attachedFile) {
        message = `Some files were added before the upload failed. ${message}`
        try {
          await onChanged()
        } catch (refreshError) {
          message += ` The material list could not be refreshed: ${
            refreshError instanceof Error ? refreshError.message : 'unknown error'
          }`
        }
      }
      report(message)
    } finally {
      setWorking(false)
    }
  }

  async function removeFile(file: MaterialFile) {
    if (!window.confirm(`Remove "${file.file_name}" from this material?`)) return
    setWorking(true)
    report('')
    try {
      await resourceRequest<void>(
        `admin/materials/${material.id}/files/${file.id}/`,
        { method: 'DELETE' },
      )
      await reportAndRefresh('File removed.')
    } catch (caught) {
      report(caught instanceof Error ? caught.message : 'Could not remove file.')
    } finally {
      setWorking(false)
    }
  }

  async function deleteMaterial() {
    if (!window.confirm(`Delete "${material.title}" and all its files?`)) return
    setWorking(true)
    report('')
    try {
      await resourceRequest<void>(`admin/materials/${material.id}/`, {
        method: 'DELETE',
      })
      await reportAndRefresh('Material and its files were deleted.')
    } catch (caught) {
      report(caught instanceof Error ? caught.message : 'Could not delete material.')
    } finally {
      setWorking(false)
    }
  }

  return (
    <article className="material-card" aria-labelledby={`material-title-${material.id}`}>
      <div className="material-card-heading">
        <div>
          <span className="material-kind">{materialKindLabel(material.kind)}</span>
          <h3 id={`material-title-${material.id}`}>{material.title}</h3>
          <p>{material.description || 'No description provided.'}</p>
        </div>
        <div className="group-actions">
          <button
            className="text-button"
            disabled={working || videoEditing}
            onClick={() => {
              setTitle(material.title)
              setDescription(material.description)
              setSelectedGroups(material.groups.map((group) => group.id))
              setEditing((current) => !current)
            }}
            type="button"
          >
            {editing ? 'Cancel edit' : 'Edit'}
          </button>
          <button
            className="danger-button"
            disabled={working || videoEditing}
            onClick={() => void deleteMaterial()}
            type="button"
          >
            Delete
          </button>
        </div>
      </div>

      {editing && (
        <form className="material-edit-form" onSubmit={saveMaterial}>
          <label className="form-field" htmlFor={`material-edit-title-${material.id}`}>
            <span>Title</span>
            <input
              id={`material-edit-title-${material.id}`}
              maxLength={255}
              onChange={(event) => setTitle(event.target.value)}
              required
              value={title}
            />
          </label>
          <label className="form-field" htmlFor={`material-edit-description-${material.id}`}>
            <span>Description</span>
            <textarea
              id={`material-edit-description-${material.id}`}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              value={description}
            />
          </label>
          <label className="form-field" htmlFor={`material-edit-groups-${material.id}`}>
            <span>Groups</span>
            <select
              id={`material-edit-groups-${material.id}`}
              multiple
              onChange={(event) => setSelectedGroups(selectedGroupIds(event.currentTarget))}
              size={Math.max(2, Math.min(groups.length, 5))}
              value={selectedGroups.map(String)}
            >
              {groups.map((group) => (
                <option key={group.id} value={group.id}>{group.name}</option>
              ))}
            </select>
          </label>
          <button className="primary-button compact-button" disabled={working} type="submit">
            {working ? 'Saving…' : 'Save changes'}
          </button>
        </form>
      )}

      <div className="material-groups">
        <strong>Groups</strong>
        {material.groups.length > 0 ? (
          material.groups.map((group) => (
            <span className="material-group-tag" key={group.id}>{group.name}</span>
          ))
        ) : (
          <span className="material-muted">Not assigned to a group</span>
        )}
      </div>

      <div className="material-files-section">
        <h4>Files ({material.files.length})</h4>
        {material.files.length > 0 ? (
          <ul className="material-file-list">
            {material.files.map((file) => (
              <li className="admin-material-file" key={file.id}>
                <div className="admin-material-file-heading">
                  <span>
                    <strong>{file.file_name}</strong>
                    <small>{formatFileSize(file.size_bytes)}</small>
                  </span>
                  <button
                    aria-label={`Remove ${file.file_name}`}
                    className="danger-button"
                    disabled={working}
                    onClick={() => void removeFile(file)}
                    type="button"
                  >
                    Remove
                  </button>
                </div>
                <MaterialFilePreview
                  file={file}
                  previewUrl={previewUrls[file.id]?.url}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="material-muted">No files attached.</p>
        )}
        {previewError && <p className="material-preview-error" role="alert">{previewError}</p>}
      </div>

      <div className="material-add-files">
        <label className="form-field" htmlFor={`material-add-files-${material.id}`}>
          <span>Add files (up to 50 MB each)</span>
          <input
            accept={MATERIAL_FILE_ACCEPT}
            disabled={working || videoEditing}
            id={`material-add-files-${material.id}`}
            multiple
            onChange={(event) => {
              setFilesToAdd(Array.from(event.currentTarget.files ?? []))
              setEditedFilesToAdd(new Map())
            }}
            ref={fileInput}
            type="file"
          />
        </label>
        {filesToAdd.map((file, index) =>
          isVideoFile(file) ? (
            <VideoUploadEditor
              disabled={working || videoEditing}
              editedFile={editedFilesToAdd.get(file)}
              file={file}
              key={`${file.name}-${file.lastModified}-${file.size}-${index}`}
              maxFileSizeBytes={MAX_FILE_SIZE_BYTES}
              onEdited={(editedFile) => {
                setEditedFilesToAdd((current) =>
                  updateEditedVideo(current, file, editedFile),
                )
              }}
              onProcessingChange={setVideoEditing}
            />
          ) : null,
        )}
        {filesToUpload.length > 0 && (
          <button
            className="secondary-button compact-button"
            disabled={working || videoEditing}
            onClick={() => void addFiles()}
            type="button"
          >
            {working
              ? 'Uploading…'
              : `Upload ${filesToUpload.length} file${filesToUpload.length === 1 ? '' : 's'}`}
          </button>
        )}
        {fileProgress.length > 0 && (
          <ul className="material-upload-progress" aria-live="polite">
            {fileProgress.map((upload, index) => (
              <li key={`${upload.fileName}-${index}`}>
                <span>{upload.fileName} · {upload.status}</span>
                <progress
                  aria-label={`${upload.fileName} upload progress`}
                  max={100}
                  value={upload.progress}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  )
}

function AdminMaterialsPage() {
  const { logout, user } = useAuth()
  const pendingApproval = usePendingApprovalCount()
  const [materials, setMaterials] = useState<LearningMaterial[]>([])
  const [groups, setGroups] = useState<StudentGroupOption[]>([])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [kind, setKind] = useState<LearningMaterial['kind']>('DOCUMENT')
  const [selectedGroups, setSelectedGroups] = useState<number[]>([])
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [editedFiles, setEditedFiles] = useState<Map<File, File>>(() => new Map())
  const [fileProgress, setFileProgress] = useState<FileUploadProgress[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [videoEditing, setVideoEditing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const updateProgress = useCallback(
    (index: number, progress: number, statusText: string) => {
      setFileProgress((current) =>
        current.map((item, itemIndex) =>
          itemIndex === index
            ? { ...item, progress, status: statusText }
            : item,
        ),
      )
    },
    [],
  )
  const uploadFiles = useMaterialUpload(updateProgress)
  const filesToUpload = expandEditedFiles(selectedFiles, editedFiles)

  const loadMaterials = useCallback(async () => {
    const [availableMaterials, availableGroups] = await Promise.all([
      resourceRequest<LearningMaterial[]>('admin/materials/'),
      resourceRequest<StudentGroupOption[]>('learning/groups/'),
    ])
    setMaterials(availableMaterials)
    setGroups(availableGroups)
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      resourceRequest<LearningMaterial[]>('admin/materials/'),
      resourceRequest<StudentGroupOption[]>('learning/groups/'),
    ])
      .then(([availableMaterials, availableGroups]) => {
        if (active) {
          setMaterials(availableMaterials)
          setGroups(availableGroups)
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(caught instanceof Error ? caught.message : 'Could not load materials.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  function report(message: string, messageKind: 'error' | 'success' = 'error') {
    if (messageKind === 'success') {
      setNotice(message)
      setError('')
    } else {
      setError(message)
      setNotice('')
    }
  }

  async function createMaterial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (videoEditing) {
      report('Wait for video editing to finish before creating the material.')
      return
    }
    if (filesToUpload.length === 0) {
      report('Choose at least one file for the material.')
      return
    }
    if (filesToUpload.some((file) => file.size > MAX_FILE_SIZE_BYTES)) {
      report('Each file must be 50 MB or smaller.')
      return
    }
    setSaving(true)
    setFileProgress(
      filesToUpload.map((file) => ({
        fileName: file.name,
        progress: 0,
        status: 'Waiting',
      })),
    )
    report('')
    let materialCreated = false
    try {
      const uploadedFiles = await uploadFiles(filesToUpload)
      await resourceRequest<LearningMaterial>('admin/materials/', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          kind,
          groups: selectedGroups,
          files: uploadedFiles,
        }),
      })
      materialCreated = true
      setTitle('')
      setDescription('')
      setKind('DOCUMENT')
      setSelectedGroups([])
      setSelectedFiles([])
      setEditedFiles(new Map())
      setFileProgress([])
      if (fileInput.current) fileInput.current.value = ''
      report('Material created and assigned.', 'success')
      try {
        await loadMaterials()
      } catch (caught) {
        report(
          'Material created, but the list could not be refreshed: ' +
            (caught instanceof Error ? caught.message : 'unknown error'),
        )
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Could not create material.'
      report(
        materialCreated
          ? `Material created, but a follow-up action failed: ${message}`
          : message,
      )
    } finally {
      setSaving(false)
    }
  }

  async function signOut() {
    try {
      await logout()
    } catch (caught) {
      report(caught instanceof Error ? caught.message : 'Could not sign out.')
    }
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Brand />
        <AdminNavigation
          pendingCount={pendingApproval.count}
          countError={pendingApproval.error}
          isSuperAdmin={user?.role === 'SUPER_ADMIN'}
          onSignOut={signOut}
        />
      </header>
      <section className="materials-content">
        <div className="groups-heading">
          <span className="eyebrow">ADMIN TOOLS</span>
          <h1>Learning materials</h1>
          <p>Upload resources and share them with the student groups that need them.</p>
        </div>
        <form className="material-create-form" onSubmit={createMaterial}>
          <div className="material-form-heading">
            <h2>Create a material</h2>
            <p>
              Files upload directly to secure storage and may be up to 50 MB each.
              Trim or crop videos before upload; both the original and edited copy are kept.
            </p>
          </div>
          <div className="material-form-fields">
            <label className="form-field" htmlFor="material-kind">
              <span>Type</span>
              <select
                id="material-kind"
                onChange={(event) => setKind(event.target.value as LearningMaterial['kind'])}
                value={kind}
              >
                <option value="VIDEO">Video</option>
                <option value="DOCUMENT">Document</option>
                <option value="ASSIGNMENT">Assignment</option>
                <option value="OTHER">Other</option>
              </select>
            </label>
            <label className="form-field" htmlFor="material-title">
              <span>Title</span>
              <input
                id="material-title"
                maxLength={255}
                onChange={(event) => setTitle(event.target.value)}
                required
                value={title}
              />
            </label>
            <label className="form-field material-description-field" htmlFor="material-description">
              <span>Description</span>
              <textarea
                id="material-description"
                onChange={(event) => setDescription(event.target.value)}
                rows={3}
                value={description}
              />
            </label>
            <label className="form-field material-group-field" htmlFor="material-groups">
              <span>Assign to groups</span>
              <select
                id="material-groups"
                multiple
                onChange={(event) => setSelectedGroups(selectedGroupIds(event.currentTarget))}
                size={Math.max(2, Math.min(groups.length, 5))}
                value={selectedGroups.map(String)}
              >
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>{group.name}</option>
                ))}
              </select>
              <small>Use Ctrl or Command to select more than one group.</small>
            </label>
            <label className="form-field material-file-field" htmlFor="material-files">
              <span>Files (at least one; 50 MB maximum per file)</span>
              <input
                accept={MATERIAL_FILE_ACCEPT}
                disabled={saving || videoEditing}
                id="material-files"
                multiple
                onChange={(event) => {
                  const files = Array.from(event.currentTarget.files ?? [])
                  setSelectedFiles(files)
                  setEditedFiles(new Map())
                  setFileProgress(
                    files.map((file) => ({
                      fileName: file.name,
                      progress: 0,
                      status:
                        file.size > MAX_FILE_SIZE_BYTES
                          ? 'Over 50 MB limit'
                          : 'Waiting',
                    })),
                  )
                  if (files.some((file) => file.size > MAX_FILE_SIZE_BYTES)) {
                    report('Each file must be 50 MB or smaller.')
                  }
                }}
                ref={fileInput}
                required={selectedFiles.length === 0}
                type="file"
              />
            </label>
          </div>
          <div className="video-editor-list">
            {selectedFiles.map((file, index) =>
              isVideoFile(file) ? (
                <VideoUploadEditor
                  disabled={saving || videoEditing}
                  editedFile={editedFiles.get(file)}
                  file={file}
                  key={`${file.name}-${file.lastModified}-${file.size}-${index}`}
                  maxFileSizeBytes={MAX_FILE_SIZE_BYTES}
                  onEdited={(editedFile) => {
                    setEditedFiles((current) =>
                      updateEditedVideo(current, file, editedFile),
                    )
                  }}
                  onProcessingChange={setVideoEditing}
                />
              ) : null,
            )}
          </div>
          {fileProgress.length > 0 && (
            <ul className="material-upload-progress" aria-live="polite">
              {fileProgress.map((upload, index) => (
                <li key={`${upload.fileName}-${index}`}>
                  <span>{upload.fileName} ({formatFileSize(filesToUpload[index]?.size ?? 0)}) · {upload.status}</span>
                  <progress
                    aria-label={`${upload.fileName} upload progress`}
                    max={100}
                    value={upload.progress}
                  />
                </li>
              ))}
            </ul>
          )}
          {error && <Message>{error}</Message>}
          {notice && <Message kind="success">{notice}</Message>}
          <button className="primary-button" disabled={saving || videoEditing} type="submit">
            {saving ? 'Uploading and saving…' : 'Create material'}
          </button>
        </form>

        <div className="group-list-heading material-list-heading">
          <h2>All materials</h2>
          <span>{materials.length} {materials.length === 1 ? 'material' : 'materials'}</span>
        </div>
        {loading ? (
          <p className="groups-empty" role="status">Loading materials…</p>
        ) : materials.length === 0 ? (
          <p className="groups-empty">No materials yet. Create your first material above.</p>
        ) : (
          <div className="material-list">
            {materials.map((material) => (
              <AdminMaterialCard
                groups={groups}
                key={material.id}
                material={material}
                onChanged={loadMaterials}
                report={report}
              />
            ))}
          </div>
        )}
      </section>
    </main>
  )
}

type AdminStudent = {
  id: number
  name: string
  email: string
  email_verified_at: string | null
  groups: StudentGroupOption[]
}

type AdminStudentsData = {
  pending_approval: AdminStudent[]
  active: AdminStudent[]
  unverified: AdminStudent[]
}

const EMPTY_STUDENTS: AdminStudentsData = {
  pending_approval: [],
  active: [],
  unverified: [],
}

function selectedGroupIds(select: HTMLSelectElement): number[] {
  return Array.from(select.selectedOptions, (option) => Number(option.value))
}

function AdminStudentsPage() {
  const { logout, user } = useAuth()
  const pendingApproval = usePendingApprovalCount()
  const [students, setStudents] = useState<AdminStudentsData>(EMPTY_STUDENTS)
  const [groups, setGroups] = useState<StudentGroup[]>([])
  const [pendingSelections, setPendingSelections] = useState<Record<number, number[]>>({})
  const [activeSelections, setActiveSelections] = useState<Record<number, number[]>>({})
  const [loading, setLoading] = useState(true)
  const [savingStudentId, setSavingStudentId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const applyStudentData = useCallback(
    (data: AdminStudentsData, availableGroups: StudentGroup[]) => {
      setStudents(data)
      setGroups(availableGroups)
      setPendingSelections(
        Object.fromEntries(
          data.pending_approval.map((student) => [
            student.id,
            student.groups.map((group) => group.id),
          ]),
        ),
      )
      setActiveSelections(
        Object.fromEntries(
          data.active.map((student) => [
            student.id,
            student.groups.map((group) => group.id),
          ]),
        ),
      )
    },
    [],
  )

  const loadStudents = useCallback(async () => {
    const [data, availableGroups] = await Promise.all([
      resourceRequest<AdminStudentsData>('learning/students/'),
      resourceRequest<StudentGroup[]>('learning/groups/'),
    ])
    applyStudentData(data, availableGroups)
  }, [applyStudentData])

  useEffect(() => {
    let active = true
    Promise.all([
      resourceRequest<AdminStudentsData>('learning/students/'),
      resourceRequest<StudentGroup[]>('learning/groups/'),
    ])
      .then(([data, availableGroups]) => {
        if (active) applyStudentData(data, availableGroups)
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(caught instanceof Error ? caught.message : 'Could not load students.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [applyStudentData])

  async function refreshAfterChange(message: string) {
    setNotice(message)
    await loadStudents()
    await pendingApproval.refresh()
  }

  async function approveStudent(student: AdminStudent) {
    const selected = pendingSelections[student.id] ?? []
    if (selected.length === 0) {
      setError('Choose at least one group before approving a student.')
      return
    }
    setSavingStudentId(student.id)
    setError('')
    setNotice('')
    try {
      await resourceRequest<AdminStudent>(
        `learning/students/${student.id}/approve/`,
        {
          method: 'POST',
          body: JSON.stringify({ groups: selected }),
        },
      )
      await refreshAfterChange(`${student.name} was approved.`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not approve student.')
    } finally {
      setSavingStudentId(null)
    }
  }

  async function rejectStudent(student: AdminStudent) {
    if (!window.confirm(`Reject ${student.name}'s student account?`)) return
    setSavingStudentId(student.id)
    setError('')
    setNotice('')
    try {
      await resourceRequest<AdminStudent>(
        `learning/students/${student.id}/reject/`,
        { method: 'POST' },
      )
      await refreshAfterChange(`${student.name}'s request was rejected.`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not reject student.')
    } finally {
      setSavingStudentId(null)
    }
  }

  async function saveActiveGroups(student: AdminStudent) {
    setSavingStudentId(student.id)
    setError('')
    setNotice('')
    try {
      await resourceRequest<AdminStudent>(
        `learning/students/${student.id}/groups/`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            groups: activeSelections[student.id] ?? [],
          }),
        },
      )
      await refreshAfterChange(`Groups updated for ${student.name}.`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update groups.')
    } finally {
      setSavingStudentId(null)
    }
  }

  async function removeStudent(student: AdminStudent) {
    const confirmed = window.confirm(
      `Remove ${student.name} from active students? Their account will be marked rejected.`,
    )
    if (!confirmed) {
      return
    }
    setSavingStudentId(student.id)
    setError('')
    setNotice('')
    try {
      await resourceRequest<void>(`learning/students/${student.id}/`, {
        method: 'DELETE',
      })
      await refreshAfterChange(`${student.name} was removed from active students.`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not remove student.')
    } finally {
      setSavingStudentId(null)
    }
  }

  async function signOut() {
    try {
      await logout()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not sign out.')
    }
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Brand />
        <AdminNavigation
          pendingCount={pendingApproval.count}
          countError={pendingApproval.error}
          isSuperAdmin={user?.role === 'SUPER_ADMIN'}
          onSignOut={signOut}
        />
      </header>
      <section className="students-content">
        <div className="groups-heading students-heading">
          <span className="eyebrow">ADMIN TOOLS</span>
          <h1>Students</h1>
          <p>Review applications, assign groups, and manage student access.</p>
        </div>
        {error && <Message>{error}</Message>}
        {notice && <Message kind="success">{notice}</Message>}
        {loading ? (
          <p className="groups-empty" role="status">Loading students…</p>
        ) : (
          <>
            <section
              className="student-section"
              aria-labelledby="pending-students-heading"
            >
              <div className="group-list-heading">
                <h2 id="pending-students-heading">Pending approval</h2>
                <span>{students.pending_approval.length}</span>
              </div>
              {students.pending_approval.length === 0 ? (
                <p className="groups-empty">No verified students are waiting for approval.</p>
              ) : (
                <ul className="pending-student-list">
                  {students.pending_approval.map((student) => {
                    const selected = pendingSelections[student.id] ?? []
                    const isSaving = savingStudentId === student.id
                    return (
                      <li className="pending-student-card" key={student.id}>
                        <div className="student-identity">
                          <h3>{student.name}</h3>
                          <span>{student.email}</span>
                          <span className="verified-date">
                            Verified {student.email_verified_at
                              ? new Date(student.email_verified_at).toLocaleString()
                              : 'date unavailable'}
                          </span>
                        </div>
                        <label className="student-group-select">
                          <span>Assign to groups</span>
                          <select
                            aria-label={`Groups for ${student.name}`}
                            disabled={groups.length === 0 || isSaving}
                            multiple
                            onChange={(event) => {
                              const groupIds = selectedGroupIds(event.currentTarget)
                              setPendingSelections((current) => ({
                                ...current,
                                [student.id]: groupIds,
                              }))
                            }}
                            size={Math.min(Math.max(groups.length, 2), 5)}
                            value={selected.map(String)}
                          >
                            {groups.map((group) => (
                              <option key={group.id} value={group.id}>
                                {group.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="student-actions">
                          <button
                            className="primary-button compact-button"
                            disabled={isSaving || selected.length === 0}
                            onClick={() => void approveStudent(student)}
                            type="button"
                          >
                            {isSaving ? 'Saving…' : 'Approve'}
                          </button>
                          <button
                            className="danger-button"
                            disabled={isSaving}
                            onClick={() => void rejectStudent(student)}
                            type="button"
                          >
                            Reject
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
              {groups.length === 0 && students.pending_approval.length > 0 && (
                <p className="students-help">
                  Create a group before approving students.
                </p>
              )}
            </section>

            <section className="student-section" aria-labelledby="active-students-heading">
              <div className="group-list-heading">
                <h2 id="active-students-heading">Active students</h2>
                <span>{students.active.length}</span>
              </div>
              {students.active.length === 0 ? (
                <p className="groups-empty">No active students yet.</p>
              ) : (
                <div className="active-students-table-wrap">
                  <table className="active-students-table">
                    <thead>
                      <tr>
                        <th scope="col">Student</th>
                        <th scope="col">Groups</th>
                        <th scope="col">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {students.active.map((student) => {
                        const selected = activeSelections[student.id] ?? []
                        const isSaving = savingStudentId === student.id
                        return (
                          <tr key={student.id}>
                            <td>
                              <strong>{student.name}</strong>
                              <span className="student-email">{student.email}</span>
                            </td>
                            <td>
                              <label className="student-group-select">
                                <span className="visually-hidden">Groups for {student.name}</span>
                                <select
                                  aria-label={`Groups for ${student.name}`}
                                  disabled={groups.length === 0 || isSaving}
                                  multiple
                                  onChange={(event) => {
                                    const groupIds = selectedGroupIds(event.currentTarget)
                                    setActiveSelections((current) => ({
                                      ...current,
                                      [student.id]: groupIds,
                                    }))
                                  }}
                                  size={Math.min(Math.max(groups.length, 2), 5)}
                                  value={selected.map(String)}
                                >
                                  {groups.map((group) => (
                                    <option key={group.id} value={group.id}>
                                      {group.name}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </td>
                            <td>
                              <div className="student-actions">
                                <button
                                  className="primary-button compact-button"
                                  disabled={isSaving}
                                  onClick={() => void saveActiveGroups(student)}
                                  type="button"
                                >
                                  {isSaving ? 'Saving…' : 'Save groups'}
                                </button>
                                <button
                                  className="danger-button"
                                  disabled={isSaving}
                                  onClick={() => void removeStudent(student)}
                                  type="button"
                                >
                                  Remove
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {groups.length === 0 && students.active.length > 0 && (
                <p className="students-help">No groups exist. Create one to assign students.</p>
              )}
            </section>

            <section
              className="student-section unverified-section"
              aria-labelledby="unverified-students-heading"
            >
              <div className="group-list-heading">
                <h2 id="unverified-students-heading">Email not verified</h2>
                <span>{students.unverified.length}</span>
              </div>
              {students.unverified.length === 0 ? (
                <p className="groups-empty">No students are waiting to verify their email.</p>
              ) : (
                <ul className="unverified-student-list">
                  {students.unverified.map((student) => (
                    <li key={student.id}>
                      <span>{student.name}</span>
                      <span>{student.email}</span>
                      <span>Email verification pending</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </section>
    </main>
  )
}

type ManagedAdmin = {
  id: number
  name: string
  email: string
  status: 'INVITED' | 'ACTIVE'
  last_login: string | null
}

function SuperAdminAdminsPage() {
  const { logout, user } = useAuth()
  const pendingApproval = usePendingApprovalCount()
  const [admins, setAdmins] = useState<ManagedAdmin[]>([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyAdminId, setBusyAdminId] = useState<number | null>(null)
  const [inviting, setInviting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadAdmins = useCallback(async () => {
    const result = await resourceRequest<ManagedAdmin[]>(
      'auth/super-admin/admins/',
    )
    setAdmins(result)
  }, [])

  useEffect(() => {
    let active = true
    resourceRequest<ManagedAdmin[]>('auth/super-admin/admins/')
      .then((result) => {
        if (active) setAdmins(result)
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(caught instanceof Error ? caught.message : 'Could not load admins.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function inviteAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setInviting(true)
    setError('')
    setNotice('')
    try {
      const invited = await resourceRequest<ManagedAdmin>(
        'auth/super-admin/admins/',
        {
          method: 'POST',
          body: JSON.stringify({ name, email }),
        },
      )
      setName('')
      setEmail('')
      setNotice(`Invitation sent to ${invited.email}.`)
      await loadAdmins()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not invite admin.')
      if (caught instanceof ApiError && caught.status === 503) {
        try {
          await loadAdmins()
        } catch (loadError) {
          setError(
            `${caught.message} The invite was created, but the admin list could not be refreshed: ` +
              (loadError instanceof Error ? loadError.message : 'unknown error'),
          )
        }
      }
    } finally {
      setInviting(false)
    }
  }

  async function resendInvite(admin: ManagedAdmin) {
    setBusyAdminId(admin.id)
    setError('')
    setNotice('')
    try {
      const result = await resourceRequest<{ detail: string }>(
        `auth/super-admin/admins/${admin.id}/resend/`,
        { method: 'POST' },
      )
      setNotice(`${result.detail} (${admin.email})`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not resend invite.')
    } finally {
      setBusyAdminId(null)
    }
  }

  async function revokeAdmin(admin: ManagedAdmin) {
    if (!window.confirm(`Revoke access for ${admin.name} (${admin.email})?`)) {
      return
    }
    setBusyAdminId(admin.id)
    setError('')
    setNotice('')
    try {
      await resourceRequest<void>(`auth/super-admin/admins/${admin.id}/`, {
        method: 'DELETE',
      })
      setNotice(`Access revoked for ${admin.email}.`)
      await loadAdmins()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not revoke admin.')
    } finally {
      setBusyAdminId(null)
    }
  }

  async function signOut() {
    try {
      await logout()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not sign out.')
    }
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Brand />
        <AdminNavigation
          pendingCount={pendingApproval.count}
          countError={pendingApproval.error}
          isSuperAdmin={user?.role === 'SUPER_ADMIN'}
          onSignOut={signOut}
        />
      </header>
      <section className="admin-management-content">
        <div className="groups-heading">
          <span className="eyebrow">SUPER ADMIN TOOLS</span>
          <h1>Manage admins</h1>
          <p>Invite administrators and control their access to Okuhle Digital.</p>
        </div>
        <form className="admin-invite-form" onSubmit={inviteAdmin}>
          <div className="admin-invite-fields">
            <Field
              label="Admin name"
              value={name}
              onChange={setName}
              autoComplete="name"
            />
            <Field
              label="Admin email"
              type="email"
              value={email}
              onChange={setEmail}
              autoComplete="email"
            />
          </div>
          <button className="primary-button" disabled={inviting} type="submit">
            {inviting ? 'Sending invite…' : 'Invite admin'}
          </button>
        </form>
        {error && <Message>{error}</Message>}
        {notice && <Message kind="success">{notice}</Message>}
        <section className="student-section admin-list-section">
          <div className="group-list-heading">
            <h2>Administrators</h2>
            <span>{admins.length}</span>
          </div>
          {loading ? (
            <p className="groups-empty" role="status">Loading admins…</p>
          ) : admins.length === 0 ? (
            <p className="groups-empty">No admins have been invited yet.</p>
          ) : (
            <div className="active-students-table-wrap">
              <table className="admin-management-table">
                <thead>
                  <tr>
                    <th scope="col">Admin</th>
                    <th scope="col">Status</th>
                    <th scope="col">Last login</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {admins.map((admin) => {
                    const isBusy = busyAdminId === admin.id
                    return (
                      <tr key={admin.id}>
                        <td>
                          <strong>{admin.name}</strong>
                          <span>{admin.email}</span>
                        </td>
                        <td>
                          <span className={`admin-status-badge ${admin.status.toLowerCase()}`}>
                            {admin.status === 'INVITED' ? 'Invited' : 'Active'}
                          </span>
                        </td>
                        <td>
                          {admin.last_login ? (
                            <time dateTime={admin.last_login}>
                              {new Date(admin.last_login).toLocaleString()}
                            </time>
                          ) : (
                            'Never'
                          )}
                        </td>
                        <td>
                          <div className="admin-management-actions">
                            {admin.status === 'INVITED' && (
                              <button
                                className="text-button"
                                disabled={isBusy}
                                onClick={() => void resendInvite(admin)}
                                type="button"
                              >
                                {isBusy ? 'Sending…' : 'Resend invite'}
                              </button>
                            )}
                            <button
                              className="danger-button"
                              disabled={isBusy}
                              onClick={() => void revokeAdmin(admin)}
                              type="button"
                            >
                              {isBusy ? 'Updating…' : 'Revoke access'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </section>
    </main>
  )
}

function SuperAdminSettingsPage() {
  const { logout, user } = useAuth()
  const pendingApproval = usePendingApprovalCount()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function submitChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    const change: {
      current_password: string
      new_email?: string
      new_password?: string
    } = {
      current_password: currentPassword,
    }
    if (newEmail.trim()) change.new_email = newEmail.trim()
    if (newPassword) change.new_password = newPassword

    try {
      const result = await resourceRequest<{ detail: string }>(
        'auth/super-admin/account/change-request/',
        {
          method: 'POST',
          body: JSON.stringify(change),
        },
      )
      setCurrentPassword('')
      setNewEmail('')
      setNewPassword('')
      setNotice(result.detail)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not request account change.')
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    try {
      await logout()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not sign out.')
    }
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Brand />
        <AdminNavigation
          pendingCount={pendingApproval.count}
          countError={pendingApproval.error}
          isSuperAdmin={user?.role === 'SUPER_ADMIN'}
          onSignOut={signOut}
        />
      </header>
      <section className="admin-management-content">
        <div className="groups-heading">
          <span className="eyebrow">SUPER ADMIN SETTINGS</span>
          <h1>Change my email or password</h1>
          <p>Enter your current password to request a protected account change.</p>
        </div>
        <div className="super-admin-settings-card">
          {error && <Message>{error}</Message>}
          {notice && <Message kind="success">{notice}</Message>}
          <form className="super-admin-settings-form" onSubmit={submitChange}>
            <Field
              label="Current password"
              type="password"
              value={currentPassword}
              onChange={setCurrentPassword}
              autoComplete="current-password"
            />
            <Field
              label="New email"
              type="email"
              value={newEmail}
              onChange={setNewEmail}
              autoComplete="email"
              required={false}
            />
            <Field
              label="New password"
              type="password"
              value={newPassword}
              onChange={setNewPassword}
              autoComplete="new-password"
              required={false}
              minLength={8}
            />
            <p className="field-hint">
              Enter at least one new value. Email changes are confirmed at the new
              address; password-only changes are confirmed at your current email.
            </p>
            <button
              className="primary-button"
              disabled={busy || !currentPassword || (!newEmail.trim() && !newPassword)}
              type="submit"
            >
              {busy ? 'Sending confirmation…' : 'Send confirmation email'}
            </button>
          </form>
        </div>
      </section>
    </main>
  )
}

function SuperAdminChangeConfirmPage() {
  const [searchParams] = useSearchParams()
  const { logout, user } = useAuth()
  const pendingApproval = usePendingApprovalCount()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const token = searchParams.get('token') ?? ''

  async function confirmChange() {
    setBusy(true)
    setError('')
    try {
      const result = await resourceRequest<{
        detail: string
        password_changed: boolean
      }>('auth/super-admin/account/change-confirm/', {
        method: 'POST',
        body: JSON.stringify({ token }),
      })
      setNotice(result.detail)
      setConfirmed(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not confirm account change.')
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    try {
      await logout()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not sign out.')
    }
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Brand />
        <AdminNavigation
          pendingCount={pendingApproval.count}
          countError={pendingApproval.error}
          isSuperAdmin={user?.role === 'SUPER_ADMIN'}
          onSignOut={signOut}
        />
      </header>
      <section className="dashboard-card">
        <span className="eyebrow">SUPER ADMIN SETTINGS</span>
        <h1>Confirm account change</h1>
        <p>Confirm the requested change to your super-admin account.</p>
        {error && <Message>{error}</Message>}
        {notice && <Message kind="success">{notice}</Message>}
        {!confirmed && (
          <button
            className="primary-button button-link"
            disabled={busy || !token}
            onClick={() => void confirmChange()}
            type="button"
          >
            {busy ? 'Confirming…' : 'Confirm change'}
          </button>
        )}
        {!token && !confirmed && (
          <Message>The confirmation link does not contain a token.</Message>
        )}
        <Link className="secondary-button button-link" to="/admin">
          Return to admin home
        </Link>
      </section>
    </main>
  )
}

function StudentNavigation({ onSignOut }: { onSignOut: () => void }) {
  return (
    <nav className="student-navigation" aria-label="Student navigation">
      <Link className="text-button" to="/student">My dashboard</Link>
      <button className="text-button" onClick={onSignOut} type="button">
        Sign out
      </button>
    </nav>
  )
}

function StudentDashboardPage() {
  const { logout, user } = useAuth()
  const [groups, setGroups] = useState<StudentGroupOption[]>([])
  const [materials, setMaterials] = useState<LearningMaterial[]>([])
  const [selectedGroup, setSelectedGroup] = useState<number | 'all'>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    let checking = false

    const refreshDashboard = async () => {
      if (checking) return
      checking = true
      try {
        const availableGroups = await resourceRequest<StudentGroupOption[]>(
          'learning/student/groups/',
        )
        if (!active) return
        setGroups(availableGroups)
        if (
          selectedGroup !== 'all' &&
          !availableGroups.some((group) => group.id === selectedGroup)
        ) {
          setLoading(true)
          setMaterials([])
          setSelectedGroup('all')
          return
        }
        const filter =
          selectedGroup === 'all' ? '' : `?group=${selectedGroup}`
        const availableMaterials = await resourceRequest<LearningMaterial[]>(
          `learning/student/materials/${filter}`,
        )
        if (active) {
          setMaterials(availableMaterials)
          setError('')
        }
      } catch (caught) {
        if (active) {
          setGroups([])
          setMaterials([])
          setError(
            caught instanceof Error
              ? caught.message
              : 'Could not load your learning materials.',
          )
        }
      } finally {
        checking = false
        if (active) setLoading(false)
      }
    }

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refreshDashboard()
    }
    void refreshDashboard()
    const timer = window.setInterval(() => void refreshDashboard(), 10_000)
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [selectedGroup])

  async function signOut() {
    try {
      await logout()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not sign out.')
    }
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Brand />
        <StudentNavigation onSignOut={signOut} />
      </header>
      <section className="student-dashboard-content">
        <div className="groups-heading">
          <span className="eyebrow">YOUR LEARNING SPACE</span>
          <h1>Welcome{user?.name ? `, ${user.name}` : ''}</h1>
          <p>Explore the latest materials shared with your groups.</p>
        </div>
        <section className="student-dashboard-tools" aria-label="Group filter">
          <div className="student-dashboard-groups">
            <h2>Your groups</h2>
            {groups.length > 0 ? (
              <ul className="student-group-tags">
                {groups.map((group) => (
                  <li className="material-group-tag" key={group.id}>{group.name}</li>
                ))}
              </ul>
            ) : (
              <p className="student-dashboard-muted">You have not been assigned to a group yet.</p>
            )}
          </div>
          <label className="student-material-filter" htmlFor="student-group-filter">
            <span>Show materials from</span>
            <select
              id="student-group-filter"
              onChange={(event) => {
                const value = event.currentTarget.value
                setLoading(true)
                setMaterials([])
                setSelectedGroup(value === 'all' ? 'all' : Number(value))
              }}
              value={selectedGroup}
            >
              <option value="all">All groups</option>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>{group.name}</option>
              ))}
            </select>
          </label>
        </section>
        {error && <Message>{error}</Message>}
        <div className="group-list-heading student-material-list-heading">
          <h2>Learning materials</h2>
          {!loading && (
            <span>{materials.length} {materials.length === 1 ? 'material' : 'materials'}</span>
          )}
        </div>
        {loading ? (
          <p className="groups-empty" role="status">Loading your materials…</p>
        ) : materials.length === 0 ? (
          <p className="groups-empty">
            {groups.length === 0
              ? 'Once an administrator assigns you to a group, shared materials will appear here.'
              : 'No materials have been shared with this group yet.'}
          </p>
        ) : (
          <div className="student-material-list">
            {materials.map((material) => (
              <article className="student-material-card" key={material.id}>
                <div className="student-material-card-heading">
                  <span className="material-kind">{materialKindLabel(material.kind)}</span>
                  <time dateTime={material.created_at}>
                    {new Date(material.created_at).toLocaleDateString()}
                  </time>
                </div>
                <h3>{material.title}</h3>
                <p>{material.description || 'No description provided.'}</p>
                <ul className="student-group-tags" aria-label="Shared with groups">
                  {material.groups.map((group) => (
                    <li className="material-group-tag" key={group.id}>{group.name}</li>
                  ))}
                </ul>
                <Link
                  className="secondary-button button-link student-material-open"
                  to={`/student/materials/${material.id}`}
                >
                  View material
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}

type PreviewUrl = {
  url: string
  expiresAt: number
}

function previewKind(file: MaterialFile): 'video' | 'pdf' | 'image' | null {
  if (file.file_type.startsWith('video/')) return 'video'
  if (file.file_type === 'application/pdf') return 'pdf'
  if (file.file_type.startsWith('image/')) return 'image'
  return null
}

function MaterialFilePreview({
  file,
  previewUrl,
}: {
  file: MaterialFile
  previewUrl?: string
}) {
  const kind = previewKind(file)
  if (kind === 'video') {
    return previewUrl ? (
      <video
        aria-label={`Play ${file.file_name}`}
        className="student-file-video"
        controls
        preload="metadata"
        src={previewUrl}
      />
    ) : (
      <p className="student-dashboard-muted" role="status">
        Preparing video preview…
      </p>
    )
  }
  if (kind === 'pdf') {
    return previewUrl ? (
      <iframe
        className="student-file-pdf"
        loading="lazy"
        src={previewUrl}
        title={`Preview ${file.file_name}`}
      />
    ) : (
      <p className="student-dashboard-muted" role="status">
        Preparing document preview…
      </p>
    )
  }
  if (kind === 'image') {
    return previewUrl ? (
      <img
        alt={`Preview of ${file.file_name}`}
        className="student-file-image"
        loading="lazy"
        src={previewUrl}
      />
    ) : (
      <p className="student-dashboard-muted" role="status">
        Preparing image preview…
      </p>
    )
  }
  return null
}

function StudentMaterialDetailPage() {
  const { materialId = '' } = useParams()
  const { logout } = useAuth()
  const [material, setMaterial] = useState<LearningMaterial | null>(null)
  const [previewUrls, setPreviewUrls] = useState<Record<number, PreviewUrl>>({})
  const previewUrlsRef = useRef<Record<number, PreviewUrl>>({})
  const [loading, setLoading] = useState(true)
  const [downloadingFileId, setDownloadingFileId] = useState<number | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    let checking = false

    const refreshMaterial = async () => {
      if (checking) return
      checking = true
      try {
        const latestMaterial = await resourceRequest<LearningMaterial>(
          `learning/student/materials/${encodeURIComponent(materialId)}/`,
        )
        if (!active) return
        setMaterial(latestMaterial)
        const availableIds = new Set(latestMaterial.files.map((file) => file.id))
        const currentUrls = Object.fromEntries(
          Object.entries(previewUrlsRef.current).filter(([id]) =>
            availableIds.has(Number(id)),
          ),
        )
        const previewsToSign = latestMaterial.files.filter((file) => {
          if (!previewKind(file)) return false
          const current = currentUrls[file.id]
          return !current || current.expiresAt < Date.now() + 30_000
        })
        const newUrls = await Promise.all(
          previewsToSign.map(async (file) => {
            const result = await resourceRequest<{ url: string; expires_in: number }>(
              `learning/student/materials/${latestMaterial.id}/files/${file.id}/preview/`,
            )
            return [
              file.id,
              {
                url: result.url,
                expiresAt: Date.now() + result.expires_in * 1000,
              },
            ] as const
          }),
        )
        if (!active) return
        const nextUrls = {
          ...currentUrls,
          ...Object.fromEntries(newUrls),
        }
        previewUrlsRef.current = nextUrls
        setPreviewUrls(nextUrls)
        setError('')
      } catch (caught) {
        if (active) {
          if (caught instanceof ApiError && [403, 404].includes(caught.status)) {
            setMaterial(null)
            previewUrlsRef.current = {}
            setPreviewUrls({})
            setError('This material is no longer available to your account.')
          } else {
            setError(
              caught instanceof Error
                ? caught.message
                : 'Could not load this material.',
            )
          }
        }
      } finally {
        checking = false
        if (active) setLoading(false)
      }
    }

    void refreshMaterial()
    const timer = window.setInterval(() => void refreshMaterial(), 10_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [materialId])

  async function downloadFile(file: MaterialFile) {
    setDownloadingFileId(file.id)
    setError('')
    try {
      const result = await resourceRequest<{ url: string; expires_in: number }>(
        `learning/student/materials/${material?.id}/files/${file.id}/download/`,
      )
      window.location.assign(result.url)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not download this file.')
    } finally {
      setDownloadingFileId(null)
    }
  }

  async function signOut() {
    try {
      await logout()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not sign out.')
    }
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Brand />
        <StudentNavigation onSignOut={signOut} />
      </header>
      <section className="student-dashboard-content student-material-detail-content">
        <Link className="student-back-link" to="/student">← Back to my materials</Link>
        {loading ? (
          <p className="groups-empty" role="status">Loading material…</p>
        ) : error && !material ? (
          <Message>{error}</Message>
        ) : material ? (
          <>
            <div className="student-material-detail-heading">
              <span className="material-kind">{materialKindLabel(material.kind)}</span>
              <h1>{material.title}</h1>
              <time dateTime={material.created_at}>
                {new Date(material.created_at).toLocaleDateString()}
              </time>
              <p>{material.description || 'No description provided.'}</p>
              <ul className="student-group-tags" aria-label="Shared with groups">
                {material.groups.map((group) => (
                  <li className="material-group-tag" key={group.id}>{group.name}</li>
                ))}
              </ul>
            </div>
            {error && <Message>{error}</Message>}
            <section className="student-detail-files" aria-label="Material files">
              {material.files.length === 0 ? (
                <p className="groups-empty">No files are currently attached.</p>
              ) : material.files.map((file) => {
                const previewUrl = previewUrls[file.id]?.url
                return (
                  <article className="student-detail-file" key={file.id}>
                    <div className="student-detail-file-heading">
                      <div>
                        <h2>{file.file_name}</h2>
                        <span>{formatFileSize(file.size_bytes)}</span>
                      </div>
                      <button
                        className="primary-button compact-button"
                        disabled={downloadingFileId === file.id}
                        onClick={() => void downloadFile(file)}
                        type="button"
                      >
                        {downloadingFileId === file.id ? 'Preparing…' : 'Download'}
                      </button>
                    </div>
                    <MaterialFilePreview file={file} previewUrl={previewUrl} />
                  </article>
                )
              })}
            </section>
          </>
        ) : (
          <p className="groups-empty">This material is not available.</p>
        )}
      </section>
    </main>
  )
}

function StudentMaterialDetailRoute() {
  const { materialId = '' } = useParams()
  return <StudentMaterialDetailPage key={materialId} />
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/check-email" element={<CheckEmailPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/accept-invite" element={<AcceptInvitePage />} />
      <Route path="/password-reset" element={<PasswordResetPage />} />
      <Route path="/password-reset/confirm" element={<PasswordResetConfirmPage />} />
      <Route
        path="/admin"
        element={
          <ProtectedRoute allow={(user) => user.role === 'SUPER_ADMIN' || user.role === 'ADMIN'}>
            <StatusPage
              heading="Welcome to your admin space."
              detail="Manage student groups and organize learning materials from your admin space."
            />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/groups"
        element={
          <ProtectedRoute allow={(user) => user.role === 'SUPER_ADMIN' || user.role === 'ADMIN'}>
            <AdminGroupsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/materials"
        element={
          <ProtectedRoute allow={(user) => user.role === 'SUPER_ADMIN' || user.role === 'ADMIN'}>
            <AdminMaterialsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/students"
        element={
          <ProtectedRoute allow={(user) => user.role === 'SUPER_ADMIN' || user.role === 'ADMIN'}>
            <AdminStudentsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/admins"
        element={
          <ProtectedRoute allow={(user) => user.role === 'SUPER_ADMIN'}>
            <SuperAdminAdminsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/settings/confirm"
        element={
          <ProtectedRoute allow={(user) => user.role === 'SUPER_ADMIN'}>
            <SuperAdminChangeConfirmPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/settings"
        element={
          <ProtectedRoute allow={(user) => user.role === 'SUPER_ADMIN'}>
            <SuperAdminSettingsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/materials/:materialId"
        element={
          <ProtectedRoute allow={(user) => user.role === 'STUDENT' && user.status === 'ACTIVE'}>
            <StudentMaterialDetailRoute />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student"
        element={
          <ProtectedRoute allow={(user) => user.role === 'STUDENT' && user.status === 'ACTIVE'}>
            <StudentDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/waiting"
        element={
          <ProtectedRoute allow={(user) => user.role === 'STUDENT' && user.status === 'PENDING_APPROVAL'}>
            <StatusPage
              heading="You’re in the queue."
              detail="Your email is verified. An administrator will review your account, and we’ll check for updates automatically every 15 seconds."
              pollForApproval
            />
          </ProtectedRoute>
        }
      />
      <Route
        path="/declined"
        element={
          <ProtectedRoute allow={(user) => user.role === 'STUDENT' && user.status === 'REJECTED'}>
            <StatusPage
              heading="Request declined."
              detail="Your request to join this learning platform was declined. Contact an administrator if you think this is a mistake."
            />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
