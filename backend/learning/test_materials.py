from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

from django.test import override_settings
from rest_framework.test import APITestCase

from accounts.models import User
from learning.material_serializers import MAX_FILE_SIZE_BYTES
from learning.material_storage import StorageNotConfigured, create_upload_url
from learning.models import Material, MaterialFile, MaterialGroup, StudentGroup

MATERIALS_URL = "/api/admin/materials/"
SIGN_URL = f"{MATERIALS_URL}uploads/sign/"


class AdminMaterialApiTests(APITestCase):
    def create_user(self, email, role, status):
        return User.objects.create_user(
            email=email,
            name=email.split("@")[0],
            password="a-strong-password",
            role=role,
            status=status,
        )

    def setUp(self):
        self.admin = self.create_user(
            "material-admin@example.com",
            User.Role.ADMIN,
            User.Status.ACTIVE,
        )
        self.student = self.create_user(
            "material-student@example.com",
            User.Role.STUDENT,
            User.Status.ACTIVE,
        )
        self.group = StudentGroup.objects.create(name="Year 1")
        self.second_group = StudentGroup.objects.create(name="Year 2")
        self.uploaded_file = {
            "file_key": f"materials/{self.admin.pk}/{'a' * 32}/lesson.pdf",
            "file_name": "lesson.pdf",
            "file_type": "application/pdf",
            "size_bytes": 1234,
        }

    def create_material(self):
        material = Material.objects.create(
            title="Lesson",
            description="Read this",
            kind=Material.Kind.DOCUMENT,
            created_by=self.admin,
        )
        MaterialGroup.objects.create(material=material, group=self.group)
        return material

    def test_admin_can_sign_allowed_file_upload_with_server_checked_size(self):
        self.client.force_login(self.admin)
        with patch(
            "learning.material_views.create_upload_url",
            return_value="https://storage.example/upload",
        ) as create_upload_url:
            response = self.client.post(
                SIGN_URL,
                {
                    "file_name": "lecture.pdf",
                    "file_type": "application/pdf",
                    "size_bytes": MAX_FILE_SIZE_BYTES,
                },
                format="json",
            )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["file_key"].startswith(f"materials/{self.admin.pk}/"))
        self.assertEqual(response.data["file_type"], "application/pdf")
        self.assertEqual(
            response.data["upload_url"],
            "https://storage.example/upload",
        )
        self.assertEqual(response.data["upload_method"], "PUT")
        self.assertEqual(
            response.data["upload_headers"],
            {"Content-Type": "application/pdf"},
        )
        create_upload_url.assert_called_once_with(
            response.data["file_key"],
            "application/pdf",
            MAX_FILE_SIZE_BYTES,
        )

    def test_signing_rejects_unsupported_mime_and_files_over_50_mb(self):
        self.client.force_login(self.admin)
        with patch("learning.material_views.create_upload_url") as create_upload_url:
            unsupported = self.client.post(
                SIGN_URL,
                {
                    "file_name": "script.exe",
                    "file_type": "application/octet-stream",
                    "size_bytes": 10,
                },
                format="json",
            )
            oversized = self.client.post(
                SIGN_URL,
                {
                    "file_name": "large.mp4",
                    "file_type": "video/mp4",
                    "size_bytes": MAX_FILE_SIZE_BYTES + 1,
                },
                format="json",
            )

        self.assertEqual(unsupported.status_code, 400)
        self.assertEqual(oversized.status_code, 400)
        create_upload_url.assert_not_called()

    def test_upload_signing_fails_explicitly_when_storage_is_not_configured(self):
        self.client.force_login(self.admin)
        with patch(
            "learning.material_views.create_upload_url",
            side_effect=StorageNotConfigured("Storage is not configured."),
        ):
            response = self.client.post(
                SIGN_URL,
                {
                    "file_name": "lesson.pdf",
                    "file_type": "application/pdf",
                    "size_bytes": 1024,
                },
                format="json",
            )

        self.assertEqual(response.status_code, 503)
        self.assertIn("Storage is not configured", response.data["detail"])

    @patch(
        "learning.material_views.create_download_url",
        return_value="https://storage.example/preview",
    )
    def test_admin_can_preview_an_attached_video(self, create_download_url):
        material = self.create_material()
        video_file = MaterialFile.objects.create(
            material=material,
            file_key=f"materials/{self.admin.pk}/{'c' * 32}/lecture.mp4",
            file_name="lecture.mp4",
            file_type="video/mp4",
            size_bytes=1234,
        )
        self.client.force_login(self.admin)

        response = self.client.get(
            f"{MATERIALS_URL}{material.pk}/files/{video_file.pk}/preview/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["url"], "https://storage.example/preview")
        create_download_url.assert_called_once_with(
            video_file.file_key,
            video_file.file_type,
            video_file.file_name,
            "inline",
        )

    def test_admin_preview_rejects_non_previewable_files_and_students(self):
        material = self.create_material()
        document = MaterialFile.objects.create(
            material=material,
            file_key=f"materials/{self.admin.pk}/{'d' * 32}/handout.docx",
            file_name="handout.docx",
            file_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            size_bytes=1234,
        )
        self.client.force_login(self.admin)
        with patch("learning.material_views.create_download_url") as create_download_url:
            unsupported = self.client.get(
                f"{MATERIALS_URL}{material.pk}/files/{document.pk}/preview/"
            )
        self.assertEqual(unsupported.status_code, 400)
        create_download_url.assert_not_called()

        self.client.force_login(self.student)
        forbidden = self.client.get(
            f"{MATERIALS_URL}{material.pk}/files/{document.pk}/preview/"
        )
        self.assertEqual(forbidden.status_code, 403)

    @override_settings(
        AWS_STORAGE_BUCKET_NAME="learning-tests",
        AWS_ACCESS_KEY_ID="test-access-key",
        AWS_SECRET_ACCESS_KEY="test-secret-key",
        AWS_S3_REGION_NAME="auto",
        AWS_S3_ENDPOINT_URL="https://objects.example.test",
        AWS_S3_ADDRESSING_STYLE="path",
    )
    def test_s3_storage_generates_presigned_urls_for_the_configured_endpoint(self):
        url = create_upload_url(
            "materials/1/0123456789abcdef0123456789abcdef/lesson.pdf",
            "application/pdf",
            MAX_FILE_SIZE_BYTES,
        )

        parsed_url = urlparse(url)
        self.assertIn(
            "objects.example.test/learning-tests",
            f"{parsed_url.netloc}{parsed_url.path}",
        )
        query = parse_qs(parsed_url.query)
        self.assertIn("X-Amz-Signature", query)
        signed_headers = query["X-Amz-SignedHeaders"][0].split(";")
        self.assertIn(
            "content-length",
            signed_headers,
        )
        self.assertIn(
            "content-type",
            signed_headers,
        )

    @patch(
        "learning.material_views.get_uploaded_object",
        return_value={"size_bytes": 1234, "file_type": "application/pdf"},
    )
    def test_admin_creates_and_lists_material_with_files_and_groups(self, _head):
        self.client.force_login(self.admin)
        response = self.client.post(
            MATERIALS_URL,
            {
                "title": "Fractions",
                "description": "Lesson notes",
                "kind": Material.Kind.DOCUMENT,
                "groups": [self.group.pk, self.second_group.pk],
                "files": [self.uploaded_file],
            },
            format="json",
        )
        listed = self.client.get(MATERIALS_URL)

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["title"], "Fractions")
        self.assertEqual(response.data["files"][0]["file_name"], "lesson.pdf")
        self.assertEqual(
            {group["id"] for group in response.data["groups"]},
            {self.group.pk, self.second_group.pk},
        )
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(listed.data[0]["id"], response.data["id"])
        self.assertEqual(MaterialFile.objects.count(), 1)

    @patch(
        "learning.material_views.get_uploaded_object",
        return_value={"size_bytes": 1000, "file_type": "application/pdf"},
    )
    def test_create_rejects_uploaded_object_with_wrong_size(self, _head):
        self.client.force_login(self.admin)
        response = self.client.post(
            MATERIALS_URL,
            {
                "title": "Fractions",
                "kind": Material.Kind.DOCUMENT,
                "groups": [self.group.pk],
                "files": [self.uploaded_file],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(Material.objects.count(), 0)

    @patch(
        "learning.material_views.get_uploaded_object",
        return_value={"size_bytes": 1234, "file_type": "application/pdf"},
    )
    def test_create_rejects_a_file_key_already_attached_to_a_material(self, _head):
        material = self.create_material()
        MaterialFile.objects.create(material=material, **self.uploaded_file)
        self.client.force_login(self.admin)
        response = self.client.post(
            MATERIALS_URL,
            {
                "title": "Another lesson",
                "kind": Material.Kind.DOCUMENT,
                "groups": [self.group.pk],
                "files": [self.uploaded_file],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(Material.objects.count(), 1)

    @patch(
        "learning.material_views.get_uploaded_object",
        return_value={"size_bytes": 1234, "file_type": "application/pdf"},
    )
    def test_admin_edits_material_groups_and_adds_or_removes_files(self, _head):
        material = self.create_material()
        original_file = MaterialFile.objects.create(
            material=material,
            **self.uploaded_file,
        )
        self.client.force_login(self.admin)

        updated = self.client.patch(
            f"{MATERIALS_URL}{material.pk}/",
            {
                "title": "Updated lesson",
                "description": "Updated description",
                "groups": [self.second_group.pk],
            },
            format="json",
        )
        added = self.client.post(
            f"{MATERIALS_URL}{material.pk}/files/",
            {
                **self.uploaded_file,
                "file_key": f"materials/{self.admin.pk}/{'b' * 32}/extra.pdf",
                "file_name": "extra.pdf",
            },
            format="json",
        )
        with patch("learning.material_views.delete_uploaded_object") as delete_object:
            removed = self.client.delete(
                f"{MATERIALS_URL}{material.pk}/files/{original_file.pk}/"
            )

        material.refresh_from_db()
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(material.title, "Updated lesson")
        self.assertEqual(
            list(material.material_groups.values_list("group_id", flat=True)),
            [self.second_group.pk],
        )
        self.assertEqual(added.status_code, 201)
        self.assertEqual(removed.status_code, 204)
        self.assertFalse(MaterialFile.objects.filter(pk=original_file.pk).exists())
        delete_object.assert_called_once_with(self.uploaded_file["file_key"])

    @patch("learning.material_views.delete_uploaded_object")
    def test_deleting_material_deletes_its_storage_files(self, delete_object):
        material = self.create_material()
        second_file_key = f"materials/{self.admin.pk}/{'b' * 32}/extra.pdf"
        MaterialFile.objects.create(material=material, **self.uploaded_file)
        MaterialFile.objects.create(
            material=material,
            file_key=second_file_key,
            file_name="extra.pdf",
            file_type="application/pdf",
            size_bytes=1234,
        )
        self.client.force_login(self.admin)

        response = self.client.delete(f"{MATERIALS_URL}{material.pk}/")

        self.assertEqual(response.status_code, 204)
        self.assertFalse(Material.objects.filter(pk=material.pk).exists())
        self.assertCountEqual(
            [call.args[0] for call in delete_object.call_args_list],
            [self.uploaded_file["file_key"], second_file_key],
        )

    def test_student_cannot_list_or_upload_admin_materials(self):
        self.client.force_login(self.student)
        responses = [
            self.client.get(MATERIALS_URL),
            self.client.post(
                SIGN_URL,
                {
                    "file_name": "lesson.pdf",
                    "file_type": "application/pdf",
                    "size_bytes": 1024,
                },
                format="json",
            ),
        ]

        self.assertEqual([response.status_code for response in responses], [403, 403])
