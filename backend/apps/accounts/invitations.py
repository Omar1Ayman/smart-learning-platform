import smtplib

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework.exceptions import APIException

from .models import User


class InvitationDeliveryError(APIException):
    status_code = 503
    default_detail = "تعذّر إرسال دعوة التفعيل. لم يتم إنشاء الحساب."
    default_code = "invitation_delivery_failed"


def build_invitation_url(user: User) -> str:
    uidb64 = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    return (
        f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?uidb64={uidb64}&token={token}&invite=1"
    )


def email_disabled() -> bool:
    return getattr(settings, "EMAIL_DISABLED", False)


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
        sent = send_mail(
            subject="دعوة لتفعيل حسابك — منصة التعلم الذكية",
            message=(
                f"مرحبًا {user.first_name or ''},\n\n"
                "تم إنشاء حساب لك على منصة التعلم الذكية. "
                "افتح الرابط التالي لتعيين كلمة مرورك:\n\n"
                f"{invitation_url}\n\n"
                "الرابط صالح لمدة ساعة واحدة ويُستخدم مرة واحدة. "
                "إذا لم تكن تتوقع هذه الدعوة، يمكنك تجاهل الرسالة."
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=False,
        )
    except (OSError, smtplib.SMTPException, ValueError) as exc:
        raise InvitationDeliveryError from exc

    if sent != 1:
        raise InvitationDeliveryError()
    return invitation_url
