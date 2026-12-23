import os
import sys

# 1. Ensure the backend directory is in the Python path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from django.core.wsgi import get_wsgi_application

# 2. FORCE the settings module, overriding any typos in Vercel's env vars
os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings.prod"

app = get_wsgi_application()

# One-shot production migration switch: inert unless the platform owner
# sets RUN_MIGRATIONS_ON_STARTUP=1 in Vercel env for a single deploy,
# then turns it off. Migrations are idempotent; failures are logged
# by Vercel and surface as 500s on DB-backed endpoints until fixed.
if os.environ.get("RUN_MIGRATIONS_ON_STARTUP") == "1":
    from django.core.management import call_command

    call_command("migrate", interactive=False, verbosity=1)
# One-shot demo-login repair switch, same pattern as migrations above:
# inert unless RUN_DEMO_SEED_ON_STARTUP=1 for a single deploy. The seed
# command's own guard still requires SMART_ALLOW_DEMO_SEED set to its
# documented confirmation phrase, and operator demo passwords come from
# SMART_DEMO_SEED_<ROLE>_PASSWORD env vars (never printed). Turn the
# switch off and clear those env vars immediately after the repair.
if os.environ.get("RUN_DEMO_SEED_ON_STARTUP") == "1":
    from django.core.management import call_command

    call_command(
        "seed_demo_school",
        allow_demo_seed=True,
        rotate_passwords=True,
        interactive=False,
        verbosity=1,
    )
