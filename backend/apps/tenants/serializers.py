from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers

from apps.accounts.models import User
from apps.accounts.tokens import TenantTokenObtainPairSerializer
from apps.audit.services import log_action

from .models import Tenant


class TenantSignupSerializer(serializers.Serializer):
    """Creates a Tenant + its OWNER user atomically (spec #89): a new
    customer can start using the platform with zero developer
    involvement. Nothing here lets the caller choose their own role or
    tenant — role is hardcoded to OWNER, tenant is always brand new."""

    tenant_name = serializers.CharField(max_length=255)
    owner_email = serializers.EmailField()
    owner_password = serializers.CharField(write_only=True, min_length=10)

    def validate_owner_email(self, value):
        value = value.lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("هذا البريد الإلكتروني مستخدم بالفعل.")
        return value

    def validate(self, attrs):
        # Full AUTH_PASSWORD_VALIDATORS (common/numeric/similarity), not
        # just min_length — signup creates the tenant OWNER, the most
        # privileged account in the tenant.
        candidate = User(email=attrs.get("owner_email", ""))
        try:
            validate_password(attrs["owner_password"], user=candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"owner_password": list(exc.messages)})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        tenant = Tenant.objects.create(
            name=validated_data["tenant_name"],
            slug=Tenant.generate_unique_slug(validated_data["tenant_name"]),
        )
        owner = User.objects.create_user(
            email=validated_data["owner_email"],
            password=validated_data["owner_password"],
            tenant=tenant,
            role=User.Role.OWNER,
        )
        log_action(actor=owner, tenant=tenant, action="tenant.created", obj=tenant)
        return {"tenant": tenant, "user": owner}

    def to_representation(self, instance):
        tenant, user = instance["tenant"], instance["user"]
        token = TenantTokenObtainPairSerializer.get_token(user)
        return {
            "access": str(token.access_token),
            "refresh": str(token),
            "tenant": {"id": str(tenant.id), "name": tenant.name, "slug": tenant.slug},
            "user": {"id": str(user.id), "email": user.email, "role": user.role},
        }
