from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import EnrollmentViewSet, TeacherAssignmentViewSet
from .views_gradebook import GradebookView

router = DefaultRouter()
router.register("teacher-assignments", TeacherAssignmentViewSet, basename="teacher-assignment")
router.register("enrollments", EnrollmentViewSet, basename="enrollment")

urlpatterns = [
    path("teacher/gradebook/", GradebookView.as_view(), name="teacher-gradebook"),
] + router.urls
