from django.urls import path

from learning.material_views import (
    AdminMaterialDetailView,
    AdminMaterialFileAddView,
    AdminMaterialFileDetailView,
    AdminMaterialFilePreviewView,
    AdminMaterialListCreateView,
    MaterialUploadSigningView,
)

urlpatterns = [
    path("", AdminMaterialListCreateView.as_view(), name="admin-material-list-create"),
    path("uploads/sign/", MaterialUploadSigningView.as_view(), name="material-upload-sign"),
    path(
        "<int:pk>/files/",
        AdminMaterialFileAddView.as_view(),
        name="admin-material-file-add",
    ),
    path(
        "<int:pk>/files/<int:file_pk>/preview/",
        AdminMaterialFilePreviewView.as_view(),
        name="admin-material-file-preview",
    ),
    path(
        "<int:pk>/files/<int:file_pk>/",
        AdminMaterialFileDetailView.as_view(),
        name="admin-material-file-detail",
    ),
    path(
        "<int:pk>/",
        AdminMaterialDetailView.as_view(),
        name="admin-material-detail",
    ),
]
