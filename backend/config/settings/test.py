import tempfile

from .base import *  # noqa: F401,F403

DEBUG = False
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
SECRET_KEY = "test-secret-key-not-for-real-use"
SIMPLE_JWT = {**SIMPLE_JWT, "SIGNING_KEY": SECRET_KEY}  # noqa: F405

# Keep test uploads in an isolated workspace directory rather than the OS
# temp folder. The unique directory prevents files from one test run leaking
# into the next; git ignores these disposable test artifacts.
MEDIA_ROOT = tempfile.mkdtemp(prefix="smart_learning_test_media_", dir=BASE_DIR)

import atexit as _atexit
import shutil as _shutil

_atexit.register(_shutil.rmtree, MEDIA_ROOT, ignore_errors=True)

CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
