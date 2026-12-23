"""File upload security.

Every rule is checked at the serializer/validator level, server-side,
before a file is ever written to disk.

Wave 29 — `validate_uploaded_file` now takes an optional
`max_size_override_mb` so the tenant's `content_policy.max_file_size_mb`
can cap uploads at a lower value than the hardcoded per-type limits.
The override is applied as `min(override, per_type_limit)` — an OWNER
who sets `max_file_size_mb = 5` can't upload a 100MB video even though
the VIDEO type allows 300MB.
"""

import io
import uuid
import zipfile

from django.core.exceptions import ValidationError

try:
    import magic

    _HAS_MAGIC = True
except ImportError:  # pragma: no cover
    _HAS_MAGIC = False


# Per content_type: (allowed extensions, allowed sniffed MIME prefixes, max bytes)
UPLOAD_RULES = {
    "PDF": ({"pdf"}, {"application/pdf"}, 20 * 1024 * 1024),
    "VIDEO": ({"mp4", "webm", "mov"}, {"video/"}, 300 * 1024 * 1024),
    "IMAGE": ({"jpg", "jpeg", "png", "webp", "gif"}, {"image/"}, 5 * 1024 * 1024),
    "DOCUMENT": (
        {"pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx"},
        {"application/pdf", "application/msword", "application/vnd.", "application/zip"},
        20 * 1024 * 1024,
    ),
    "BOOK": (
        {"pdf", "epub"},
        {"application/pdf", "application/epub+zip", "application/zip"},
        50 * 1024 * 1024,
    ),
    "CHAPTER_RESOURCE": (
        {"pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "zip"},
        {"application/pdf", "application/msword", "application/vnd.", "application/zip"},
        20 * 1024 * 1024,
    ),
}

FILE_CONTENT_TYPES = set(UPLOAD_RULES)
URL_CONTENT_TYPES = {"EXTERNAL_LINK"}
TEXT_CONTENT_TYPES = {"TEXT", "SUMMARY", "LESSON_EXPLANATION"}


def validate_uploaded_file(
    uploaded_file, content_type: str, max_size_override_mb: int | None = None
) -> None:
    """Extension + real-MIME-sniff + size, per spec #78.

    `max_size_override_mb` (optional) is the tenant's `content_policy.
    max_file_size_mb`. When set, it caps the effective max size at
    `min(per_type_limit, override)`. This lets a small tutoring center
    (say, 5MB cap) block large uploads without changing the code.
    """
    rules = UPLOAD_RULES.get(content_type)
    if rules is None:
        raise ValidationError(f"لا يوجد رفع ملفات لنوع المحتوى {content_type}.")
    allowed_extensions, allowed_mime_prefixes, per_type_max = rules

    name = uploaded_file.name or ""
    extension = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if extension not in allowed_extensions:
        raise ValidationError(
            f"امتداد الملف غير مسموح لهذا النوع. المسموح: {', '.join(sorted(allowed_extensions))}."
        )

    # Effective cap = min(per_type, tenant_override)
    effective_max = per_type_max
    if max_size_override_mb is not None:
        override_bytes = max_size_override_mb * 1024 * 1024
        effective_max = min(per_type_max, override_bytes)

    if uploaded_file.size > effective_max:
        raise ValidationError(
            f"حجم الملف أكبر من الحد المسموح ({effective_max // (1024 * 1024)} ميجابايت)."
        )

    # Real content sniffing — fail closed if libmagic is unavailable.
    if not _HAS_MAGIC:
        raise ValidationError("فحص محتوى الملفات غير متاح على الخادم حاليًا. الرفع معطّل مؤقتًا.")
    head = uploaded_file.read(4096)
    uploaded_file.seek(0)
    sniffed_mime = magic.from_buffer(head, mime=True)
    if not any(sniffed_mime.startswith(prefix) for prefix in allowed_mime_prefixes):
        raise ValidationError(
            f"محتوى الملف الفعلي ({sniffed_mime}) لا يطابق امتداده. تم رفض الملف."
        )

    scan_uploaded_file(uploaded_file)


# --- Local malware scan (free, no external service) -------------------
# Honest limits: this is signature/heuristic screening, NOT a full
# antivirus engine. It blocks known-test signatures, executables
# disguised as documents, Office macros, script-bearing PDFs and
# archive bombs/executables. A real AV (ClamAV sidecar or a scanning
# API) remains the upgrade path when infrastructure allows; until
# then files are also served as attachments with nosniff (see
# content views), so a missed sample cannot execute in-browser.
_EICAR = b"EICAR-STANDARD-ANTIVIRUS-TEST-FILE"
_EXECUTABLE_MAGICS = (b"MZ", b"\x7fELF", b"#!")
_ARCHIVE_EXECUTABLE_EXTS = {
    "exe", "dll", "bat", "cmd", "ps1", "vbs", "js", "jse", "scr",
    "com", "msi", "jar", "sh", "hta", "lnk",
}
_MAX_ARCHIVE_MEMBERS = 2000
_MAX_ARCHIVE_UNCOMPRESSED = 500 * 1024 * 1024


def scan_uploaded_file(uploaded_file) -> None:
    """Raise ValidationError if the upload looks malicious."""
    uploaded_file.seek(0)
    data = uploaded_file.read()
    uploaded_file.seek(0)
    if _EICAR in data:
        raise ValidationError("تم رفض الملف: فحص الأمان رصد توقيعًا ضارًا.")
    head = data[:4096]
    if head.startswith(_EXECUTABLE_MAGICS):
        raise ValidationError("تم رفض الملف: محتواه برنامج قابل للتنفيذ وليس مستندًا.")
    if head.startswith(b"%PDF") and (
        b"/JavaScript" in data or b"/JS" in data or b"/OpenAction" in data
    ):
        raise ValidationError("تم رفض الملف: ملف PDF يحتوي على سكربتات مضمّنة.")
    if zipfile.is_zipfile(io.BytesIO(data)):
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                infos = archive.infolist()
                if len(infos) > _MAX_ARCHIVE_MEMBERS:
                    raise ValidationError("تم رفض الملف: الأرشيف يحتوي على ملفات أكثر من المسموح.")
                total = sum(i.file_size for i in infos)
                if total > _MAX_ARCHIVE_UNCOMPRESSED:
                    raise ValidationError("تم رفض الملف: حجم الأرشيف بعد فك الضغط أكبر من المسموح.")
                for info in infos:
                    name = info.filename.lower()
                    ext = name.rsplit(".", 1)[-1] if "." in name else ""
                    if ext in _ARCHIVE_EXECUTABLE_EXTS or "vbaproject" in name:
                        raise ValidationError(
                            "تم رفض الملف: يحتوي على برامج أو ماكرو قابل للتنفيذ."
                        )
        except ValidationError:
            raise
        except Exception:
            raise ValidationError("تم رفض الملف: تعذّر فحص محتواه بأمان.")


def generate_storage_filename(original_filename: str) -> str:
    """Path is a UUID + whitelisted extension — never the original name."""
    extension = original_filename.rsplit(".", 1)[-1].lower() if "." in original_filename else "bin"
    extension = "".join(ch for ch in extension if ch.isalnum())[:10] or "bin"
    return f"{uuid.uuid4()}.{extension}"
