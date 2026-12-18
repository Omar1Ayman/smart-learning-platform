import base64, hashlib
from django.conf import settings
from django.core.mail import EmailMessage, get_connection

def _fernet():
    from cryptography.fernet import Fernet
    key=base64.urlsafe_b64encode(hashlib.sha256(settings.SECRET_KEY.encode()).digest())
    return Fernet(key)

def encrypt_secret(v): return _fernet().encrypt(v.encode()).decode() if v else ""
def decrypt_secret(v):
    if not v: return ""
    try: return _fernet().decrypt(v.encode()).decode()
    except Exception: return ""

def _branding():
    try:
        from apps.platform_admin.models import PlatformBranding
        return PlatformBranding.load()
    except Exception:
        return None

def email_disabled():
    b=_branding()
    if b and b.smtp_enabled and b.smtp_host and decrypt_secret(b.smtp_password_encrypted): return False
    return getattr(settings,"EMAIL_DISABLED",False)

def send_platform_mail(subject,message,recipient_list,fail_silently=False):
    b=_branding(); recipients=[x for x in recipient_list if x]
    if b and b.smtp_enabled and b.smtp_host:
        pw=decrypt_secret(b.smtp_password_encrypted)
        if pw:
            conn=get_connection(backend="django.core.mail.backends.smtp.EmailBackend",host=b.smtp_host,port=b.smtp_port,username=b.smtp_username or None,password=pw,use_tls=b.smtp_use_tls,use_ssl=(b.smtp_port==465),timeout=15,fail_silently=fail_silently)
            return EmailMessage(subject,message,b.smtp_from_email or b.contact_email or settings.DEFAULT_FROM_EMAIL,recipients,connection=conn).send(fail_silently=fail_silently)
    return EmailMessage(subject,message,settings.DEFAULT_FROM_EMAIL,recipients).send(fail_silently=fail_silently)
