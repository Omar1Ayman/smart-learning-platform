"""Shared helper utilities."""

from rest_framework.exceptions import ValidationError


def unique_copy_name(base_name, exists_fn, max_tries=100):
    """Generate a unique copy name by appending "(نسخة)", "(نسخة 2)", ...

    `exists_fn(candidate_name) -> bool` — the caller decides what
    "already exists" means for its own scope (e.g., same tenant + grade +
    subject for Course، or same tenant for Assessment).

    Used by duplicate endpoints so a teacher can duplicate "Math Midterm"
    multiple times and get "Math Midterm (نسخة)"، "Math Midterm (نسخة 2)"،
    etc. — without a hard failure on the unique constraint (Course) or
    silent ambiguity (Assessment, which has no unique constraint on title
    but benefits from clarity).

    Raises ValidationError if max_tries is exhausted — a name so long it
    can't find a unique variant is genuinely a problem worth surfacing,
    not papering over.
    """
    candidate = f"{base_name} (نسخة)"
    if not exists_fn(candidate):
        return candidate
    for i in range(2, max_tries + 1):
        candidate = f"{base_name} (نسخة {i})"
        if not exists_fn(candidate):
            return candidate
    raise ValidationError("تعذّر توليد اسم فريد للنسخة — حاول باسم أقصر.")


# ---------------------------------------------------------------------------
# Arabic display formatting for backend-generated text (notifications,
# validation messages). One numeral system everywhere: Arabic-Indic digits
# (٠١٢٣٤٥٦٧٨٩) with ٫ as the decimal separator and ٬ for thousands —
# matching the frontend's ar-EG formatters, so a notification never shows
# «10.00» next to a screen showing «١٠».
# ---------------------------------------------------------------------------

_ARABIC_DIGITS = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")
_ARABIC_MONTHS = (
    "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
    "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
)


def arabic_number(value) -> str:
    """10 / Decimal('10.00') -> «١٠»; 8.5 -> «٨٫٥»; 1234 -> «١٬٢٣٤».

    Trailing fractional zeros are dropped (a max score of 10.00 reads
    «١٠», not «١٠٫٠٠»). Non-numeric input is returned digit-translated
    as-is rather than raising — this formats messages, never validates.
    """
    from decimal import Decimal, InvalidOperation

    try:
        number = Decimal(str(value))
    except (InvalidOperation, ValueError):
        return str(value).translate(_ARABIC_DIGITS)
    if not number.is_finite():
        return str(value).translate(_ARABIC_DIGITS)
    text = format(number.normalize(), "f")
    sign = ""
    if text.startswith("-"):
        sign, text = "-", text[1:]
    whole, dot, frac = text.partition(".")
    grouped = f"{int(whole):,}".replace(",", "٬") if whole else "٠"
    result = grouped + (f"٫{frac}" if dot and frac.strip("0") else "")
    return (sign + result).translate(_ARABIC_DIGITS)


def arabic_datetime(value) -> str:
    """Aware datetime -> «٢٤ ديسمبر ٢٠٢٦، ٨:٠٠ م» in the local timezone.

    Uses Django's current timezone (settings TIME_ZONE, Africa/Cairo;
    tenants have no per-tenant timezone field), never UTC — a homework
    due 20:00 Cairo must not notify as 19:00.
    """
    from django.utils import timezone

    if value is None:
        return ""
    local = timezone.localtime(value) if timezone.is_aware(value) else value
    hour12 = local.hour % 12 or 12
    period = "ص" if local.hour < 12 else "م"
    # Year/minute are digit-translated without thousands grouping or
    # zero-stripping: «٢٠٢٦» and «٨:٠٠», never «٢٬٠٢٦» / «٨:٠».
    return (
        f"{arabic_number(local.day)} {_ARABIC_MONTHS[local.month - 1]} "
        f"{str(local.year).translate(_ARABIC_DIGITS)}، {arabic_number(hour12)}:"
        f"{f'{local.minute:02d}'.translate(_ARABIC_DIGITS)} {period}"
    )

_CURRENCY_LABELS = {
    "EGP": "ج.م.", "SAR": "ر.س.", "USD": "دولار", "EUR": "يورو",
    "GBP": "جنيه إسترليني", "AED": "د.إ.", "KWD": "د.ك.", "QAR": "ر.ق.",
    "BHD": "د.ب.", "OMR": "ر.ع.", "JOD": "د.أ.",
}


def arabic_money(value, currency) -> str:
    """Decimal('4500') + 'EGP' -> «٤٬٥٠٠ ج.م.» (bidi-isolated).

    Backend-generated text (notifications, reminders, validation errors)
    must read like the frontend's formatMoney: Arabic-Indic digits and an
    Arabic currency label, never «4500.00 EGP». Unknown codes fall back
    to the code itself.
    """
    code = str(currency or "").strip().upper()
    label = _CURRENCY_LABELS.get(code, code)
    text = f"{arabic_number(value)} {label}".strip()
    return f"\u2066{text}\u2069"

def arabic_date(value) -> str:
    """date -> «٢٤ ديسمبر ٢٠٢٦» (no fake midnight time)."""
    if value is None:
        return ""
    return (
        f"{arabic_number(value.day)} {_ARABIC_MONTHS[value.month - 1]} "
        f"{str(value.year).translate(_ARABIC_DIGITS)}"
    )
