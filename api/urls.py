from django.urls import path

from .views_rebuilt import apply_style, enhance_face, get_result, get_status, remove_bg, upload_image

urlpatterns = [
    path('upload/', upload_image),
    path('status/<str:job_id>/', get_status),
    path('remove-bg/<str:job_id>/', remove_bg),
    path('apply-style/<str:job_id>/', apply_style),
    path('enhance-face/<str:job_id>/', enhance_face),
    path('result/<str:job_id>/', get_result),
]
