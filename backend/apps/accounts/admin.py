from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin

from .models import User


@admin.register(User)
class UserAdmin(DjangoUserAdmin):
    ordering = ["email"]
    list_display = ["email", "phone", "student_code", "tenant", "role", "is_platform_admin", "is_active"]
    list_filter = ["role", "is_platform_admin", "is_active"]
    search_fields = ["email", "phone", "student_code"]
    fieldsets = (
        (None, {"fields": ("email", "phone", "student_code", "password")}),
        ("Tenant & role", {"fields": ("tenant", "role", "is_platform_admin")}),
        (
            "Permissions",
            {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")},
        ),
        ("Dates", {"fields": ("last_login",)}),
    )
    add_fieldsets = (
        (
            None,
            {"classes": ("wide",), "fields": ("email", "password1", "password2", "tenant", "role")},
        ),
    )
