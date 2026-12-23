import smtplib

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework.exceptions import APIException

from apps.common.emailing import email_disabled as _email_disabled
from apps.common.emailing import send_platform_mail

from .models import User


class InvitationDeliveryError(APIException):
    status_code = 503
    default_detail = "تعذّر إرسال دعوة التفعيل. لم يتم إنشاء الحساب."
    default_code = "invitation_delivery_failed"


def can_issue_credential_link(actor, target: User) -> bool:
    """Who may obtain a password-setup/reset link for ``target``.

    The link is a bearer credential for the account, so this is a
    privilege boundary, not a convenience check: an ADMIN must not be
    able to take over the OWNER or a peer ADMIN, and a TEACHER who can
    merely *see* a pending student in their roster must not be able to
    activate (and thereby impersonate) that student. OWNER may issue
    for anyone in the tenant; ADMIN only for non-admin roles; anyone
    for themselves. Every surface that exposes a link — the explicit
    resend/reset actions AND serializer fields — must go through here.
    """
    if actor is None or not getattr(actor, "is_authenticated", False):
        return False
    if actor.id == target.id or actor.role == User.Role.OWNER:
        return True
    if actor.role != User.Role.ADMIN or target.role in (
        User.Role.OWNER,
        User.Role.ADMIN,
    ):
        return False
    if target.role == User.Role.TEACHER:
        # Minting a teacher's bearer link IS teacher management: respect
        # the owner's admins_can_manage_teachers policy.
        from apps.tenants.permissions import user_can

        return user_can(actor, "admins_can_manage_teachers")
    return True


def build_invitation_url(user: User) -> str:
    uidb64 = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    return (
        f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?uidb64={uidb64}&token={token}&invite=1"
    )


def email_disabled() -> bool:
    return _email_disabled()


def send_account_invitation(user: User) -> str:
    """Return the activation URL, emailing it when possible.

    The URL is ALWAYS returned to the (OWNER/ADMIN) caller so it can be
    shared manually (e.g. WhatsApp) — many students/parents have no
    email at all. Mail is sent only when the user has an email AND
    outbound email is enabled; a delivery failure in that case still
    raises so account creation rolls back instead of stranding a user
    whose only copy of the link was the failed email.
    """
    invitation_url = build_invitation_url(user)

    if not user.email or email_disabled():
        return invitation_url

    try:
        sent = send_platform_mail(
            subject="دعوة لتفعيل حسابك — منصة التعلم الذكية",
            message=(
                f"مرحبًا {user.first_name or ''},\n\n"
                "تم إنشاء حساب لك على منصة التعلم الذكية. "
                "افتح الرابط التالي لتعيين كلمة مرورك:\n\n"
                f"{invitation_url}\n\n"
                "الرابط صالح لمدة ساعة واحدة ويُستخدم مرة واحدة. "
                "إذا لم تكن تتوقع هذه الدعوة، يمكنك تجاهل الرسالة."
            ),
            recipient_list=[user.email],
            fail_silently=False,
        )
    except (OSError, smtplib.SMTPException, ValueError) as exc:
        raise InvitationDeliveryError from exc

    if sent != 1:
        raise InvitationDeliveryError()
    return invitation_url
