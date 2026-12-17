from django.contrib.auth.base_user import BaseUserManager

from .identity import normalize_phone


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create_user(self, email=None, password=None, **extra_fields):
        # Email is optional (students / phone-only users have none).
        # Blank becomes None so the unique constraint allows many
        # email-less rows.
        if email:
            email = self.normalize_email(email).lower()
        else:
            email = None
        if "phone" in extra_fields:
            extra_fields["phone"] = normalize_phone(extra_fields["phone"])
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email=None, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email, password=None, **extra_fields):
        # Platform admins / superusers still sign in by email — it stays
        # mandatory here even though regular users may not have one.
        if not email:
            raise ValueError("Superuser must have an email address.")
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_platform_admin", True)
        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")
        return self._create_user(email, password, **extra_fields)

    def for_tenant(self, tenant):
        """Parity with TenantScopedManager.for_tenant() (apps/common/models.py)
        even though User can't inherit TenantScopedModel — AbstractUser
        already defines fields that would collide with it (see models.py)."""
        tenant_id = getattr(tenant, "id", tenant)
        return self.filter(tenant_id=tenant_id)
