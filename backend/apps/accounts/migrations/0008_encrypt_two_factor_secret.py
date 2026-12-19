"""Encrypt existing plaintext TOTP secrets at rest.

The field is widened first (a Fernet token is longer than the raw
base32 secret), then every non-empty legacy value is re-encrypted with
the same ``enc:v1:`` format apps.accounts.two_factor writes. Values
already carrying the prefix are left untouched, so the migration is
idempotent. Reverse is a no-op for the data step: decrypting back to
plaintext on rollback would silently undo a security fix; the widened
field is harmless to keep.
"""

from django.db import migrations, models


def encrypt_existing_secrets(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    pending = [
        user
        for user in User.objects.exclude(two_factor_secret="")
        if not user.two_factor_secret.startswith("enc:v1:")
    ]
    if not pending:
        return
    # Imported lazily: only needed when legacy rows actually exist.
    from apps.accounts.two_factor import encrypt_totp_secret

    for user in pending:
        user.two_factor_secret = encrypt_totp_secret(user.two_factor_secret)
    User.objects.bulk_update(pending, ["two_factor_secret"])


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0007_user_phone_optional_email"),
    ]

    operations = [
        migrations.AlterField(
            model_name="user",
            name="two_factor_secret",
            field=models.CharField(blank=True, default="", max_length=255),
        ),
        migrations.RunPython(
            encrypt_existing_secrets,
            reverse_code=migrations.RunPython.noop,
        ),
    ]
