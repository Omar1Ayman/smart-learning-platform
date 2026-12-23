"""
Base settings — shared by dev/test/prod. Never import this directly;
DJANGO_SETTINGS_MODULE always points at one of the environment-specific
files, which import * from here and override what needs overriding.
"""

from datetime import timedelta
from pathlib import Path

import sentry_sdk
from decouple import Csv, config
from sentry_sdk.integrations.django import DjangoIntegration

BASE_DIR = Path(__file__).resolve().parent.parent.parent

SECRET_KEY = config("DJANGO_SECRET_KEY", default="dev-insecure-key-change-me-before-prod")
DEBUG = False  # every environment file must explicitly opt in to True
ALLOWED_HOSTS = config("DJANGO_ALLOWED_HOSTS", default="localhost,127.0.0.1", cast=Csv())

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # third-party
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "django_filters",
    # local apps — common first, everything else depends on it
    "apps.common",
    "apps.tenants",
    "apps.accounts",
    "apps.academics",
    "apps.people",
    "apps.content",
    "apps.questions",
    "apps.assessments",
    "apps.audit",
    "apps.exam_engine",
    "apps.dashboard",
    "apps.tenant_ops",
    "apps.platform_admin",
    "apps.billing",
    "apps.notifications",
    "apps.timetable",
    "apps.messaging",
    "apps.fees",
    "apps.attendance",
    "apps.school_ops",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "apps.common.middleware.ApiNoStoreMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]


WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": config("DB_NAME", default="smart_learning"),
        "USER": config("DB_USER", default="smart_learning"),
        "PASSWORD": config("DB_PASSWORD", default="smart_learning"),
        "HOST": config("DB_HOST", default="localhost"),
        "PORT": config("DB_PORT", default="5432"),
        "CONN_MAX_AGE": config("DB_CONN_MAX_AGE", default=60, cast=int),
    }
}

AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 10},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "ar"
TIME_ZONE = "Africa/Cairo"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"

STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"
        if not DEBUG
        else "django.contrib.staticfiles.storage.StaticFilesStorage"
    },
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Mandatory 2FA for the platform admin and tenant OWNERs
# (apps/common/two_factor_enforcement.py). TWO_FACTOR_ENFORCEMENT is
# off | grace | enforce and defaults to "grace" — required users are
# warned via login/me + the frontend banner but nothing is blocked, so
# deploying never locks anyone out. To start blocking after the grace
# period, either set TWO_FACTOR_ENFORCEMENT=enforce, or set
# TWO_FACTOR_ENFORCE_AFTER to an ISO date/datetime (blocking then
# switches on automatically when it passes; while it is in the future
# it also defers an "enforce" mode). Blocked users can still reach 2FA
# setup/enable, me, logout, and change-password.
# Dedicated at-rest encryption key (SMTP password, TOTP secrets),
# separated from SECRET_KEY/JWT signing. Optional for backward
# compatibility: unset = legacy SECRET_KEY-derived key; set = new
# values encrypt under it, old ciphertext still decrypts.
SECRET_ENCRYPTION_KEY = config("SECRET_ENCRYPTION_KEY", default="")
TWO_FACTOR_ENFORCEMENT = config("TWO_FACTOR_ENFORCEMENT", default="grace")
TWO_FACTOR_ENFORCE_AFTER = config("TWO_FACTOR_ENFORCE_AFTER", default="")

REST_FRAMEWORK = {
    # JWT auth + the mandatory-2FA block. The block lives in the
    # authentication class because most views declare their own
    # permission_classes and would bypass DEFAULT_PERMISSION_CLASSES;
    # public views opt out with authentication_classes = [].
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "apps.common.two_factor_enforcement.TwoFactorEnforcingJWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.IsAuthenticated",
        "apps.common.permissions.TwoFactorEnforcedPermission",
    ),
    "DEFAULT_PAGINATION_CLASS": "apps.common.pagination.StandardPagination",
    "PAGE_SIZE": 10,
    "DEFAULT_FILTER_BACKENDS": (
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ),
    "EXCEPTION_HANDLER": "apps.common.exceptions.custom_exception_handler",
    "DEFAULT_RENDERER_CLASSES": ("rest_framework.renderers.JSONRenderer",),
    "DEFAULT_THROTTLE_CLASSES": (),
    "DEFAULT_THROTTLE_RATES": {},
    # Behind exactly one trusted proxy (Vercel edge / Railway). Without
    # this, DRF throttling keys on the full X-Forwarded-For chain, so
    # clients can spoof extra hops to rotate throttle buckets; with it,
    # the real client IP is used and limits bucket per user/IP.
    "NUM_PROXIES": 1,
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
    "ALGORITHM": "HS256",
    "SIGNING_KEY": SECRET_KEY,
    "AUTH_HEADER_TYPES": ("Bearer",),
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",
    "AUTH_TOKEN_CLASSES": ("rest_framework_simplejwt.tokens.AccessToken",),
    "TOKEN_OBTAIN_SERIALIZER": "apps.accounts.tokens.TenantTokenObtainPairSerializer",
}

REFRESH_TOKEN_COOKIE_NAME = "refresh_token"
REFRESH_TOKEN_COOKIE_PATH = "/api/v1/auth/"
REFRESH_TOKEN_COOKIE_SAMESITE = "Strict"

CORS_ALLOWED_ORIGINS = config("CORS_ALLOWED_ORIGINS", default="http://localhost:3000", cast=Csv())
CORS_ALLOW_CREDENTIALS = True

FRONTEND_URL = config("FRONTEND_URL", default="http://localhost:3000")

EMAIL_BACKEND = config("EMAIL_BACKEND", default="django.core.mail.backends.console.EmailBackend")
EMAIL_HOST = config("EMAIL_HOST", default="")
EMAIL_PORT = config("EMAIL_PORT", default=587, cast=int)
EMAIL_HOST_USER = config("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = config("EMAIL_HOST_PASSWORD", default="")
EMAIL_USE_TLS = config("EMAIL_USE_TLS", default=True, cast=bool)
EMAIL_USE_SSL = config("EMAIL_USE_SSL", default=False, cast=bool)
# Weekly parent digest emails: off unless explicitly enabled (and --send is passed).
PARENT_DIGEST_EMAILS_ENABLED = config("PARENT_DIGEST_EMAILS_ENABLED", default=False, cast=bool)
DEFAULT_FROM_EMAIL = config("DEFAULT_FROM_EMAIL", default="noreply@smart-learning.local")
# Production settings recompute this from env completeness; dashboard SMTP
# can still enable sending at runtime (apps.common.emailing).
EMAIL_DISABLED = False

# Reset links are bearer credentials sitting in inboxes; 1 hour is
# plenty and shrinks the exposure window vs the previous 3 days.
PASSWORD_RESET_TIMEOUT = 60 * 60

DATA_UPLOAD_MAX_MEMORY_SIZE = 2_621_440  # 2.5 MB non-file body cap
DATA_UPLOAD_MAX_NUMBER_FIELDS = 1000
FILE_UPLOAD_MAX_MEMORY_SIZE = 2_621_440  # stream larger files to disk

# Global per-IP / per-user ceilings (the scoped limits below stay in force on top).
# Counters live in the Django cache: use Redis in production for best performance.
if config("GLOBAL_THROTTLE", default=True, cast=bool):
    REST_FRAMEWORK["DEFAULT_THROTTLE_CLASSES"] = (  # noqa: F405
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    )

REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"] = {  # noqa: F405
    "anon": "120/min",
    "user": "600/min",
    "login": "30/min",  # per-IP; schools share one NAT IP. Per-identifier cap below still stops account brute-force.
    # Per-identifier (email/phone/student_code) buckets on top of the
    # per-IP limits — see apps/accounts/throttling.py.
    "login_identifier": "10/hour",
    "signup": "3/hour",
    "password_reset": "3/hour",
    # Confirm is a separate bucket from request: it is also the account
    # ACTIVATION endpoint (invitation links), and a school activating a
    # class from one NAT/lab IP hit the shared 3/hour cap after three
    # students (lived journey 2026-12-17). The token itself is
    # high-entropy + single-use + 1h expiry, so 30/hour/IP still blocks
    # brute force while letting a lab activate a class.
    "password_reset_confirm": "30/hour",
    "password_reset_identifier": "5/hour",
    "refresh": "30/min",
    "demo_request": "5/hour",
    # Admissions are a public school intake flow, often from shared NAT;
    # they must not share the demo-request bucket. Status is read-only.
    "admission_apply": "20/hour",
    "admission_status": "60/hour",
    "twofa_setup": "5/hour",
    "twofa_verify": "10/min",
    "password_change": "5/hour",
    "tenant_export": "3/hour",
    "student_import": "10/hour",
    "message_send": "30/min",
    "progress_summary": "60/min",
    "attempt_event": "30/min",
}

# Throttle counters must be shared by every gunicorn worker / serverless
# instance. The default per-process LocMemCache multiplies every limit by
# the worker count (and does nothing on Vercel), so use the database cache
# (table created by `manage.py createcachetable`). Tests use LocMem.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.db.DatabaseCache",
        "LOCATION": "django_cache",
    }
}

SENTRY_DSN = config("SENTRY_DSN", default="")
SENTRY_ENVIRONMENT = config("SENTRY_ENVIRONMENT", default="production")
SENTRY_TRACES_SAMPLE_RATE = config("SENTRY_TRACES_SAMPLE_RATE", default=0.1, cast=float)

if SENTRY_DSN:
    sentry_sdk.init(
        dsn=SENTRY_DSN,
        environment=SENTRY_ENVIRONMENT,
        integrations=[DjangoIntegration()],
        send_default_pii=False,
        traces_sample_rate=SENTRY_TRACES_SAMPLE_RATE,
    )
