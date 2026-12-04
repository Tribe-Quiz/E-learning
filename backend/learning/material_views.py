import uuid

from django.conf import settings
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.exceptions import APIException
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from learning.material_serializers import (
    AdminMaterialSerializer,
    MaterialCreateSerializer,
    MaterialFileInputSerializer,
    MaterialFileSerializer,
    MaterialUpdateSerializer,
    MaterialUploadSigningSerializer,
)
from learning.material_storage import (
    StorageNotConfigured,
    StorageOperationError,
    UploadedObjectNotFound,
    create_download_url,
    create_upload_url,
    delete_uploaded_object,
    get_uploaded_object,
)
from learning.models import Material, MaterialFile, MaterialGroup, StudentGroup


class FileStorageUnavailable(APIException):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = "File storage is unavailable or not configured."
    default_code = "file_storage_unavailable"


def _handle_storage_error(error):
    if isinstance(error, StorageNotConfigured):
        raise FileStorageUnavailable(str(error)) from error
    raise FileStorageUnavailable() from error


def _verify_uploaded_file(uploaded_file, field="files"):
    try:
        stored_file = get_uploaded_object(uploaded_file["file_key"])
    except UploadedObjectNotFound as exc:
        raise serializers.ValidationError(
            {field: f"{uploaded_file['file_name']} has not finished uploading."}
        ) from exc
    except (StorageNotConfigured, StorageOperationError) as exc:
        _handle_storage_error(exc)

    if stored_file["size_bytes"] != uploaded_file["size_bytes"]:
        raise serializers.ValidationError(
            {field: f"{uploaded_file['file_name']} has an unexpected file size."}
        )
    if stored_file["file_type"] != uploaded_file["file_type"]:
        raise serializers.ValidationError(
            {field: f"{uploaded_file['file_name']} has an unexpected file type."}
        )


def _save_groups(material, group_ids):
    groups = list(StudentGroup.objects.select_for_update().filter(pk__in=group_ids))
    groups_by_id = {group.pk: group for group in groups}
    if set(groups_by_id) != set(group_ids):
        raise serializers.ValidationError(
            {"groups": "One or more selected groups no longer exist."}
        )
    MaterialGroup.objects.filter(material=material).delete()
    MaterialGroup.objects.bulk_create(
        [
            MaterialGroup(material=material, group=groups_by_id[group_id])
            for group_id in group_ids
        ]
    )


class MaterialUploadSigningView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request):
        serializer = MaterialUploadSigningSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        uploaded_file = serializer.validated_data
        file_key = (
            f"materials/{request.user.pk}/{uuid.uuid4().hex}/"
            f"{uploaded_file['file_name']}"
        )
        try:
            upload = create_upload_url(
                file_key,
                uploaded_file["file_type"],
                uploaded_file["size_bytes"],
            )
        except (StorageNotConfigured, StorageOperationError) as exc:
            _handle_storage_error(exc)
        return Response(
            {
                **uploaded_file,
                "file_key": file_key,
                "upload_url": upload,
                "upload_method": "PUT",
                "upload_headers": {"Content-Type": uploaded_file["file_type"]},
            }
        )


class AdminMaterialListCreateView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        materials = (
            Material.objects.prefetch_related("files", "material_groups__group")
            .order_by("-created_at", "-pk")
        )
        return Response(AdminMaterialSerializer(materials, many=True).data)

    def post(self, request):
        serializer = MaterialCreateSerializer(
            data=request.data,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        for uploaded_file in data["files"]:
            _verify_uploaded_file(uploaded_file)

        try:
            with transaction.atomic():
                material = Material.objects.create(
                    title=data["title"],
                    description=data["description"],
                    kind=data["kind"],
                    created_by=request.user,
                )
                _save_groups(material, data["groups"])
                MaterialFile.objects.bulk_create(
                    [
                        MaterialFile(material=material, **uploaded_file)
                        for uploaded_file in data["files"]
                    ]
                )
        except IntegrityError as exc:
            raise serializers.ValidationError(
                {"files": "One or more uploaded files are already attached."}
            ) from exc
        material = (
            Material.objects.prefetch_related("files", "material_groups__group")
            .get(pk=material.pk)
        )
        return Response(
            AdminMaterialSerializer(material).data,
            status=status.HTTP_201_CREATED,
        )


class AdminMaterialDetailView(APIView):
    permission_classes = [IsAdmin]

    def patch(self, request, pk):
        serializer = MaterialUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        with transaction.atomic():
            material = get_object_or_404(
                Material.objects.select_for_update(),
                pk=pk,
            )
            changed_fields = []
            for field in ("title", "description"):
                if field in data:
                    setattr(material, field, data[field])
                    changed_fields.append(field)
            if changed_fields:
                material.save(update_fields=changed_fields)
            if "groups" in data:
                _save_groups(material, data["groups"])
        material = (
            Material.objects.prefetch_related("files", "material_groups__group")
            .get(pk=pk)
        )
        return Response(AdminMaterialSerializer(material).data)

    def delete(self, request, pk):
        material = get_object_or_404(
            Material.objects.prefetch_related("files"),
            pk=pk,
        )
        try:
            for uploaded_file in material.files.all():
                delete_uploaded_object(uploaded_file.file_key)
        except (StorageNotConfigured, StorageOperationError) as exc:
            _handle_storage_error(exc)
        material.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminMaterialFileAddView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        serializer = MaterialFileInputSerializer(
            data=request.data,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        uploaded_file = serializer.validated_data
        _verify_uploaded_file(uploaded_file, field="file")

        try:
            with transaction.atomic():
                material = get_object_or_404(
                    Material.objects.select_for_update(),
                    pk=pk,
                )
                file_record = MaterialFile.objects.create(
                    material=material,
                    **uploaded_file,
                )
        except IntegrityError as exc:
            raise serializers.ValidationError(
                {"file_key": "This uploaded file is already attached to a material."}
            ) from exc
        return Response(
            MaterialFileSerializer(file_record).data,
            status=status.HTTP_201_CREATED,
        )


class AdminMaterialFilePreviewView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request, pk, file_pk):
        uploaded_file = get_object_or_404(
            MaterialFile.objects.filter(material_id=pk),
            pk=file_pk,
        )
        if not (
            uploaded_file.file_type.startswith("video/")
            or uploaded_file.file_type == "application/pdf"
            or uploaded_file.file_type.startswith("image/")
        ):
            raise serializers.ValidationError(
                {"detail": "Preview is not available for this file type."}
            )

        try:
            url = create_download_url(
                uploaded_file.file_key,
                uploaded_file.file_type,
                uploaded_file.file_name,
                "inline",
            )
        except (StorageNotConfigured, StorageOperationError) as exc:
            _handle_storage_error(exc)
        return Response(
            {
                "url": url,
                "expires_in": settings.AWS_S3_DOWNLOAD_URL_TTL,
            }
        )


class AdminMaterialFileDetailView(APIView):
    permission_classes = [IsAdmin]

    def delete(self, request, pk, file_pk):
        uploaded_file = get_object_or_404(
            MaterialFile,
            material_id=pk,
            pk=file_pk,
        )
        try:
            delete_uploaded_object(uploaded_file.file_key)
        except (StorageNotConfigured, StorageOperationError) as exc:
            _handle_storage_error(exc)
        uploaded_file.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
