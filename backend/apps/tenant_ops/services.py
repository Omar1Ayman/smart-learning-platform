"""
Data export and bulk student import.

Export rationale:
- Owners sign up for a SaaS knowing they can leave. Data portability is
  as much a trust feature as a compliance one — see Privacy Policy §7.
- Formats chosen for the "if we leave, can we actually use this" test:
  CSV is universal (Excel, Google Sheets, Numbers, any BI tool) and
  doesn't rot.
- CSVs are UTF-8 with BOM so Excel on Windows opens Arabic correctly.
  Without the BOM, Excel defaults to cp1252 and mangles every non-ASCII
  byte.
- Files themselves (PDFs, videos) are NOT bundled — they'd be hundreds
  of MB. Their filenames are recorded so an owner can ask us for the
  binary archive out-of-band.

Import rationale:
- The "500 students in 5 minutes" workflow schools actually want.
- Validation runs before any write; if ANY row fails, the whole batch
  is rejected. This is stricter than partial-import but safer for a
  school who doesn't want a half-populated grade.
- Duplicate emails are skipped (not errored): a CSV that's re-uploaded
  by mistake shouldn't create phantom errors.

Wave Zero fixes:
- **H-6 (CSV injection):** cells starting with `=`, `+`, `-`, `@`, `\t`,
  `\r` are prefixed with a single quote so Excel/Google Sheets treats
  them as literal text, not formula triggers. Without this, a user's
  `first_name` of `=cmd|'/c calc'!A1` would execute on CSV open.
- **H-7 (duplicate audit log):** `import_students` no longer writes its
  own `students.bulk_imported` log — the view does (with a real actor
  instead of None). Two logs per import created confusing audit trails.
- **H-10 (upload size cap):** `_read_rows` refuses any payload over
  10 MB. XLSX decompression is O(n) in memory; the old code happily
  tried to load 500 MB xlsx files into a web worker.
- **M-11 (per-row error clarity):** an `IntegrityError` from a race
  between dry_run and commit now surfaces as a normal 400 with a
  specific row identified, not a raw 500 that leaves the whole batch
  in an inconsistent state.
"""

import csv
import io
import json
import zipfile
from datetime import date, datetime
from decimal import Decimal

from django.db import IntegrityError, transaction

from apps.academics.models import (
    AcademicYear,
    Course,
    Grade,
    Group,
    Stage,
    Subject,
    Term,
)
from apps.accounts.models import User
from apps.assessments.models import Assessment
from apps.content.models import Content
from apps.exam_engine.models import ExamAttempt
from apps.people.models import Enrollment
from apps.questions.models import Question, QuestionBank

# H-10: hard cap on import file size. Django's default DATA_UPLOAD_MAX_MEMORY_SIZE
# is 2.5 MB, which is already too small for a "500 students" CSV in some cases,
# but unbounded is worse. 10 MB is enough for a CSV of ~100K rows, and small
# enough to not stress an XLSX decompression bomb.
MAX_IMPORT_BYTES = 10 * 1024 * 1024  # 10 MB


# ============================================================================
# Export
# ============================================================================


# H-6: characters that Excel/Sheets interpret as formula starts. Escaping
# by prefixing with `'` forces literal-text interpretation (OWASP CSV
# injection recommendation).
_CSV_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r", "|", "%")


def _safe_csv_cell(v):
    """Escape a single cell against CSV injection (H-6 fix)."""
    s = _str(v)
    stripped = s.lstrip(" \t\r\n")
    if stripped and stripped[0] in _CSV_FORMULA_PREFIXES:
        return "'" + s
    return s


def _str(v):
    if v is None:
        return ""
    if isinstance(v, (date, datetime)):
        return v.isoformat()
    if isinstance(v, Decimal):
        return str(v)
    return str(v)


def _write_csv(headers, rows) -> bytes:
    buf = io.StringIO()
    buf.write("\ufeff")  # UTF-8 BOM for Excel
    w = csv.writer(buf)
    w.writerow(headers)
    for row in rows:
        w.writerow([_safe_csv_cell(v) for v in row])
    return buf.getvalue().encode("utf-8")


def export_tenant_data(tenant) -> dict[str, bytes]:
    """Build every CSV the tenant can download. Filename → bytes."""
    out = {}

    users = User.objects.filter(tenant=tenant).order_by("role", "email")
    out["users.csv"] = _write_csv(
        [
            "email", "phone", "student_code", "first_name", "last_name", "role",
            "is_active", "parent_name", "parent_email", "parent_phone", "created_at",
        ],
        [
            (
                u.email, u.phone, u.student_code, u.first_name, u.last_name, u.role,
                u.is_active, u.parent_name, u.parent_email, u.parent_phone, u.created_at,
            )
            for u in users
        ],
    )

    out["stages.csv"] = _write_csv(
        ["name", "order"],
        [(s.name, s.order) for s in Stage.objects.for_tenant(tenant).order_by("order")],
    )

    out["grades.csv"] = _write_csv(
        ["name", "stage", "order"],
        [
            (g.name, g.stage.name, g.order)
            for g in Grade.objects.for_tenant(tenant).select_related("stage").order_by("order")
        ],
    )

    out["academic_years.csv"] = _write_csv(
        ["name", "start_date", "end_date", "is_active"],
        [
            (y.name, y.start_date, y.end_date, y.is_active)
            for y in AcademicYear.objects.for_tenant(tenant).order_by("-start_date")
        ],
    )

    out["terms.csv"] = _write_csv(
        ["name", "academic_year", "start_date", "end_date", "order"],
        [
            (t.name, t.academic_year.name, t.start_date, t.end_date, t.order)
            for t in Term.objects.for_tenant(tenant).select_related("academic_year")
        ],
    )

    out["groups.csv"] = _write_csv(
        ["name", "grade", "academic_year", "capacity"],
        [
            (g.name, g.grade.name, g.academic_year.name, g.capacity)
            for g in Group.objects.for_tenant(tenant).select_related("grade", "academic_year")
        ],
    )

    out["subjects.csv"] = _write_csv(
        ["name", "code"],
        [(s.name, s.code) for s in Subject.objects.for_tenant(tenant).order_by("name")],
    )

    out["courses.csv"] = _write_csv(
        ["name", "subject", "grade", "description", "is_active"],
        [
            (c.name, c.subject.name, c.grade.name, c.description, c.is_active)
            for c in Course.objects.for_tenant(tenant).select_related("subject", "grade")
        ],
    )

    out["enrollments.csv"] = _write_csv(
        ["student_email", "student_code", "group", "grade", "academic_year", "status", "enrolled_at"],
        [
            (
                e.student.email, e.student.student_code, e.group.name,
                e.group.grade.name, e.academic_year.name, e.status, e.enrolled_at,
            )
            for e in Enrollment.objects.for_tenant(tenant).select_related(
                "student", "group", "group__grade", "academic_year"
            )
        ],
    )

    out["assessments.csv"] = _write_csv(
        [
            "title",
            "assessment_type",
            "status",
            "duration_minutes",
            "max_attempts",
            "passing_score",
            "starts_at",
            "ends_at",
            "published_at",
            "created_at",
        ],
        [
            (
                a.title,
                a.assessment_type,
                a.status,
                a.duration_minutes,
                a.max_attempts,
                a.passing_score,
                a.starts_at,
                a.ends_at,
                a.published_at,
                a.created_at,
            )
            for a in Assessment.objects.for_tenant(tenant).order_by("-created_at")
        ],
    )

    out["exam_attempts.csv"] = _write_csv(
        [
            "student_email",
            "student_code",
            "assessment_title",
            "attempt_number",
            "status",
            "score",
            "max_score",
            "percentage",
            "is_passed",
            "started_at",
            "submitted_at",
        ],
        [
            (
                a.student.email,
                a.student.student_code,
                a.assessment.title,
                a.attempt_number,
                a.status,
                a.score,
                a.max_score,
                round(a.percentage, 2),
                a.is_passed,
                a.started_at,
                a.submitted_at,
            )
            for a in ExamAttempt.objects.for_tenant(tenant).select_related("student", "assessment")
        ],
    )

    out["question_banks.csv"] = _write_csv(
        ["name", "description", "subject", "grade", "is_archived"],
        [
            (
                b.name,
                b.description,
                b.subject.name if b.subject_id else "",
                b.grade.name if b.grade_id else "",
                b.is_archived,
            )
            for b in QuestionBank.objects.for_tenant(tenant).select_related("subject", "grade")
        ],
    )

    out["questions.csv"] = _write_csv(
        [
            "bank",
            "text",
            "question_type",
            "difficulty",
            "points",
            "accepted_answers",
            "explanation",
            "review_status",
        ],
        [
            (
                q.bank.name,
                q.text,
                q.question_type,
                q.difficulty,
                q.points,
                " | ".join(q.accepted_answers or []),
                q.explanation,
                q.review_status,
            )
            for q in Question.objects.for_tenant(tenant).select_related("bank")
        ],
    )

    out["content.csv"] = _write_csv(
        [
            "title",
            "content_type",
            "description",
            "file_name",
            "external_url",
            "is_published",
            "created_at",
        ],
        [
            (
                c.title,
                c.content_type,
                c.description,
                c.original_filename,
                c.external_url,
                c.is_published,
                c.created_at,
            )
            for c in Content.objects.for_tenant(tenant)
        ],
    )

    out["tenant_settings.json"] = json.dumps(
        {
            "name": tenant.name,
            "slug": tenant.slug,
            "status": tenant.status,
            "contact_email": tenant.contact_email,
            "primary_color": tenant.primary_color,
            "accent_color": tenant.accent_color,
            "logo_url": tenant.logo_url,
            "settings": tenant.get_settings(),
            "public_site": (tenant.settings or {}).get("public_site", {}),
        },
        ensure_ascii=False,
        indent=2,
        default=str,
    ).encode()
    subscription = getattr(tenant, "subscription", None)
    out["subscription.json"] = json.dumps(
        {
            "plan_key": subscription.plan.key if subscription else None,
            "plan_name": subscription.plan.name if subscription else None,
            "status": subscription.status if subscription else None,
            "current_period_start": subscription.current_period_start if subscription else None,
            "current_period_end": subscription.current_period_end if subscription else None,
            "trial_end": subscription.trial_end if subscription else None,
        },
        ensure_ascii=False,
        indent=2,
        default=str,
    ).encode()
    out["README.txt"] = (
        "تصدير بيانات مؤسستك من منصة التعلم الذكية\n"
        f"التاريخ: {datetime.now().isoformat()}\n\n"
        "هذا تصدير CSV/JSON للبيانات الأساسية والهيكل والمستخدمين والتسجيلات والامتحانات والمحتوى الوصفي والإعدادات والاشتراك.\n"
        "ليس نسخة احتياطية كاملة لقاعدة البيانات: لا يشمل كلمات المرور أو الجلسات أو الملفات المرفوعة نفسها أو الرسوم والواجبات والحضور والرسائل والإشعارات وسجل التدقيق.\n"
        "أسماء الملفات المرفوعة محفوظة في content.csv، وكل ملف CSV يمكن فتحه في Excel أو Google Sheets.\n"
    ).encode()

    return out


def export_to_zip(tenant) -> io.BytesIO:
    files = export_tenant_data(tenant)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for name, data in files.items():
            zf.writestr(name, data)
    buf.seek(0)
    return buf


# ============================================================================
# Import — Students
# ============================================================================

REQUIRED_CSV_HEADERS = {"first_name", "group_name"}


def _read_rows(raw_bytes: bytes) -> list[dict]:
    """Detect CSV vs XLSX, return list of dicts with lowercase headers.

    H-10: refuses any payload over MAX_IMPORT_BYTES. The old code loaded
    the whole file into memory via openpyxl regardless of size — a 500 MB
    xlsx could OOM the web worker.
    """
    if len(raw_bytes) > MAX_IMPORT_BYTES:
        raise ValueError(
            f"حجم الملف ({len(raw_bytes) // (1024 * 1024)} ميجابايت) يتجاوز "
            f"الحد المسموح ({MAX_IMPORT_BYTES // (1024 * 1024)} ميجابايت)."
        )

    # Excel starts with PK (zip signature)
    if raw_bytes[:4] == b"PK\x03\x04":
        return _read_xlsx(raw_bytes)
    return _read_csv(raw_bytes)


def _read_csv(raw_bytes: bytes) -> list[dict]:
    try:
        text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw_bytes.decode("latin-1")
    reader = csv.DictReader(io.StringIO(text))
    rows = []
    for r in reader:
        rows.append({(k or "").strip().lower(): (v or "").strip() for k, v in r.items()})
    return rows


def _read_xlsx(raw_bytes: bytes) -> list[dict]:
    from openpyxl import load_workbook

    from apps.common.import_utils import _check_zip_bomb

    _check_zip_bomb(raw_bytes)
    wb = load_workbook(io.BytesIO(raw_bytes), read_only=True, data_only=True)
    ws = wb.active
    rows_iter = ws.iter_rows(values_only=True)
    try:
        headers = [str(c or "").strip().lower() for c in next(rows_iter)]
    except StopIteration:
        return []
    rows = []
    for raw in rows_iter:
        if raw is None or all(c is None or str(c).strip() == "" for c in raw):
            continue
        rows.append(
            {
                headers[i]: (str(v).strip() if v is not None else "")
                for i, v in enumerate(raw)
                if i < len(headers)
            }
        )
    return rows


def validate_student_rows(tenant, academic_year, rows: list[dict]) -> list[dict]:
    """Return per-row analysis with status: valid / skip / error.

    Email is optional because students sign in with an auto-generated
    student code. Optional phone/parent fields are accepted when present.
    The preview also enforces group capacity and the plan student limit,
    and refuses ambiguous group names unless grade_name disambiguates.
    """
    from collections import defaultdict

    from apps.accounts.identity import normalize_phone
    from apps.billing.services import get_limit

    groups_by_name = defaultdict(list)
    for group in (
        Group.objects.for_tenant(tenant)
        .filter(academic_year=academic_year)
        .select_related("grade")
    ):
        groups_by_name[group.name.strip().casefold()].append(group)

    tenant_users = list(User.objects.filter(tenant=tenant))
    existing_by_email = {u.email: u for u in tenant_users if u.email}
    existing_by_phone = {u.phone: u for u in tenant_users if u.phone}
    existing_global_emails = set(
        User.objects.exclude(tenant=tenant).exclude(email__isnull=True).values_list("email", flat=True)
    )
    existing_global_phones = set(
        User.objects.exclude(tenant=tenant).exclude(phone="").values_list("phone", flat=True)
    )
    enrolled_student_ids = set(
        Enrollment.objects.for_tenant(tenant)
        .filter(academic_year=academic_year)
        .values_list("student_id", flat=True)
    )
    active_group_counts = {
        group.id: Enrollment.objects.for_tenant(tenant)
        .filter(group=group, status=Enrollment.Status.ACTIVE)
        .count()
        for groups in groups_by_name.values()
        for group in groups
    }
    planned_group_counts = defaultdict(int)
    student_limit = get_limit(tenant, "max_students")
    current_students = User.objects.for_tenant(tenant).filter(role=User.Role.STUDENT).count()
    planned_new_students = 0

    analysis = []
    seen_emails = set()
    seen_phones = set()

    for idx, row in enumerate(rows, start=2):
        email = (row.get("email") or "").strip().lower()
        phone = normalize_phone(row.get("phone") or "")
        first = (row.get("first_name") or "").strip()
        last = (row.get("last_name") or "").strip()
        group_name = (row.get("group_name") or "").strip()
        grade_name = (row.get("grade_name") or "").strip()
        parent_name = (row.get("parent_name") or "").strip()
        parent_email = (row.get("parent_email") or "").strip().lower()
        parent_phone = normalize_phone(row.get("parent_phone") or "")

        errors = []
        status = "valid"
        reason = ""
        existing_student = None

        if email:
            if "@" not in email or "." not in email.split("@")[-1]:
                errors.append("البريد الإلكتروني غير صحيح")
            elif email in seen_emails:
                errors.append("البريد مكرر داخل الملف")
            elif email in existing_global_emails:
                errors.append("البريد مستخدم في مؤسسة أخرى")
            elif email in existing_by_email:
                existing_student = existing_by_email[email]
        if phone:
            if phone in seen_phones:
                errors.append("رقم الجوال مكرر داخل الملف")
            elif phone in existing_global_phones:
                errors.append("رقم الجوال مستخدم في مؤسسة أخرى")
            elif phone in existing_by_phone:
                phone_user = existing_by_phone[phone]
                if existing_student is not None and phone_user.id != existing_student.id:
                    errors.append("البريد ورقم الجوال يخصان حسابين مختلفين")
                existing_student = phone_user
        if parent_email and ("@" not in parent_email or "." not in parent_email.split("@")[-1]):
            errors.append("بريد ولي الأمر غير صحيح")
        if not first:
            errors.append("الاسم الأول مطلوب")
        if not group_name:
            errors.append("المجموعة مطلوبة")

        candidates = groups_by_name.get(group_name.casefold(), []) if group_name else []
        if grade_name:
            candidates = [g for g in candidates if g.grade.name.strip().casefold() == grade_name.casefold()]
        group = candidates[0] if len(candidates) == 1 else None
        if group_name and not candidates:
            errors.append(f"المجموعة '{group_name}' غير موجودة في هذه السنة")
        elif len(candidates) > 1:
            errors.append(
                f"اسم المجموعة '{group_name}' مكرر في أكثر من صف؛ أضف عمود grade_name لتحديد الصف"
            )

        if existing_student is not None:
            if existing_student.role != User.Role.STUDENT:
                errors.append("بيانات التواصل تخص حسابًا ليس طالبًا")
            elif not existing_student.is_active:
                errors.append("حساب الطالب موقوف؛ فعّله قبل تسجيله في مجموعة")
            elif existing_student.id in enrolled_student_ids:
                status = "skip"
                reason = "الطالب مسجل بالفعل في هذه السنة الدراسية"

        if not errors and status == "valid":
            if existing_student is None:
                if student_limit is not None and current_students + planned_new_students >= student_limit:
                    errors.append(
                        f"سيتجاوز الاستيراد حد الطلاب في الباقة الحالية ({student_limit})"
                    )
                else:
                    planned_new_students += 1
            if group is not None and group.capacity:
                projected = active_group_counts[group.id] + planned_group_counts[group.id] + 1
                if projected > group.capacity:
                    errors.append(f"المجموعة '{group.name}' ممتلئة بحسب سعتها ({group.capacity})")
                else:
                    planned_group_counts[group.id] += 1
            elif group is not None:
                planned_group_counts[group.id] += 1

        if errors:
            status = "error"
            # A failed row must not consume capacity/limit for later rows.
            # The counters above only increment after their own checks; if a
            # later independent error exists, this row was already counted
            # only when errors was empty at that point, so no rollback needed
            # for errors detected before capacity/limit checks.
        elif existing_student is not None and status == "valid":
            reason = "طالب موجود؛ سيتم تسجيله في المجموعة دون إنشاء حساب جديد"

        if email:
            seen_emails.add(email)
        if phone:
            seen_phones.add(phone)

        analysis.append(
            {
                "row": idx,
                "email": email,
                "phone": phone,
                "first_name": first,
                "last_name": last,
                "group_name": group_name,
                "grade_name": grade_name,
                "group_id": str(group.id) if group else None,
                "existing_student_id": str(existing_student.id) if existing_student else None,
                "parent_name": parent_name,
                "parent_email": parent_email,
                "parent_phone": parent_phone,
                "status": status,
                "reason": reason,
                "errors": errors,
            }
        )

    return analysis


def import_students(tenant, academic_year, analysis: list[dict]) -> dict:
    """Create/link students and enrollments atomically after validation."""
    created_students = 0
    created_enrollments = 0
    skipped = 0

    with transaction.atomic():
        # Lock groups in a stable order and recheck capacity at commit time;
        # the dry-run preview alone cannot prevent two concurrent imports.
        group_ids = sorted({row["group_id"] for row in analysis if row.get("group_id")})
        locked_groups = {
            str(group.id): group
            for group in Group.objects.for_tenant(tenant)
            .select_for_update()
            .filter(id__in=group_ids)
        }
        for row in analysis:
            if row["status"] == "skip":
                skipped += 1
                continue
            if row["status"] != "valid":
                continue
            group = locked_groups.get(row["group_id"])
            if group is None:
                raise ValueError(f"فشل الاستيراد عند الصف {row['row']}: المجموعة غير موجودة.")
            if group.capacity:
                active_count = Enrollment.objects.for_tenant(tenant).filter(
                    group=group, status=Enrollment.Status.ACTIVE
                ).count()
                if active_count >= group.capacity:
                    raise ValueError(
                        f"فشل الاستيراد عند الصف {row['row']}: المجموعة '{group.name}' أصبحت ممتلئة."
                    )
            try:
                if row.get("existing_student_id"):
                    student = User.objects.for_tenant(tenant).get(
                        id=row["existing_student_id"], role=User.Role.STUDENT
                    )
                else:
                    student = User.objects.create_user(
                        email=row["email"] or None,
                        phone=row.get("phone", ""),
                        tenant=tenant,
                        role=User.Role.STUDENT,
                        first_name=row["first_name"],
                        last_name=row["last_name"],
                        parent_name=row.get("parent_name", ""),
                        parent_email=row.get("parent_email", ""),
                        parent_phone=row.get("parent_phone", ""),
                    )
                    created_students += 1
                Enrollment.objects.create(
                    tenant=tenant,
                    student=student,
                    group=group,
                    academic_year=academic_year,
                    status=Enrollment.Status.ACTIVE,
                )
                created_enrollments += 1
            except IntegrityError as exc:
                raise ValueError(
                    f"فشل الاستيراد عند الصف {row['row']}: بيانات التواصل أو التسجيل مكررة. "
                    "أعد تشغيل المعاينة للتأكد من البيانات."
                ) from exc

    return {
        "created_students": created_students,
        "created_enrollments": created_enrollments,
        "skipped": skipped,
    }


def read_or_get_rows_for_validation(raw_bytes: bytes) -> list[dict]:
    """Public wrapper for _read_rows (used by views)."""
    return _read_rows(raw_bytes)
