"""Seed «مدارس النور الأهلية» — the rich, presentable demo school.

One self-contained tenant (slug ``demo-noor``) that looks alive on
every screen: 3 stages / 6 grades / 8 groups, 8 teachers (phone
login), 48 students (code login), 24 parents (phone login), a full
Sun–Thu timetable, two weeks of attendance, 4 approved question
banks (all question types), exams in every state (graded / open /
upcoming / practice / draft) with real attempts and answers, fees
(paid / partial / overdue / upcoming), announcements, parent–teacher
messages, content and notifications. Dates are relative to the seed
day, so the demo is fresh whenever it is (re)seeded. The tenant runs
on the pro plan, ACTIVE for 5 years, so it never locks mid-demo.

Safety / idempotency:
  - Only ever touches the tenant with slug ``demo-noor`` (verified by
    an internal-notes marker). Other tenants are never read or wiped.
  - No fixed demo passwords exist in code. Each created account gets a
    unique random password (or an operator-supplied per-role password
    from ``SMART_DEMO_SEED_<ROLE>_PASSWORD``); generated passwords are
    printed exactly once, after the seed transaction commits.
  - Plain re-run changes no passwords and prints NO credentials (the
    previously issued ones keep working but are not recoverable); it
    only re-extends the pro subscription. ``--rotate-passwords``
    explicitly issues fresh passwords for the existing demo accounts,
    revokes their sessions, and repairs demo usability (reactivates demo
    users, clears stale demo 2FA, re-enables the public page, recreates
    any missing hero account) without deleting demo data.
  - ``--refresh`` deletes ONLY the demo-noor tenant (FK-safe order,
    see apps.tenants.deletion) and rebuilds it from scratch.
  - With DEBUG=False it refuses to run without the double opt-in
    (``--allow-demo-seed`` flag AND the ``SMART_ALLOW_DEMO_SEED``
    environment confirmation; ``--refresh`` also needs ``--confirm``).
    The guard runs before any database write. See
    apps.common.seed_guard and SECURITY.md.
  - Preflight: if any demo email/phone/student_code is already used
    by a DIFFERENT tenant, it aborts before creating anything.

Usage:
    python manage.py seed_demo_school                    # local (DEBUG)
    python manage.py seed_demo_school --rotate-passwords # fresh passwords
    # DEBUG=False (disposable demo DB only): set SMART_ALLOW_DEMO_SEED to
    # the documented confirmation phrase, then:
    python manage.py seed_demo_school --allow-demo-seed
    python manage.py seed_demo_school --allow-demo-seed --confirm --refresh
"""

from datetime import date, time, timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.academics.models import (
    AcademicYear,
    Chapter,
    Course,
    Grade,
    Group,
    Lesson,
    Stage,
    Subject,
    Term,
)
from apps.accounts.models import ParentChild, User
from apps.assessments.models import Assessment, AssessmentQuestion, AssessmentTarget
from apps.attendance.models import (
    AbsenceExcuse,
    AttendanceRecord,
    AttendanceSession,
    GroupSchedule,
)
from apps.common.seed_guard import (
    SeedCredentials,
    add_seed_guard_arguments,
    enforce_seed_guard,
    rotate_passwords,
)
from apps.content.models import Content
from apps.exam_engine.models import AttemptAnswer, ExamAttempt
from apps.fees.models import FeeCharge, FeePayment
from apps.messaging.models import Announcement, AnnouncementRecipient, Message, Thread
from apps.notifications.models import Notification
from apps.people.models import Enrollment, TeacherAssignment
from apps.questions.models import Question, QuestionBank, QuestionOption
from apps.school_ops.models import Homework, HomeworkSubmission
from apps.tenants.deletion import delete_tenant_completely
from apps.tenants.models import Tenant
from apps.timetable.models import TimetableSlot

DEMO_SLUG = "demo-noor"
DEMO_NAME = "مدارس النور الأهلية"
DEMO_MARKER = "demo-noor-seed-v1"

# Demo identifiers (owner email / admin+teacher+parent phone / student
# code). Passwords are issued per run by apps.common.seed_guard — never
# hard-code one here.
OWNER_EMAIL = "owner@demo-noor.school"
ADMIN_PHONE = "01005550101"
HERO_TEACHER_PHONE = "01005550111"  # math teacher
HERO_STUDENT_CODE = "NOOR-1001"
HERO_PARENT_PHONE = "01005550201"

# (subject key, Arabic name, code, teacher first, teacher last, phone suffix)
SUBJECTS = [
    ("arabic", "اللغة العربية", "AR", "خالد", "سعيد", "01005550114"),
    ("math", "الرياضيات", "MATH", "محمد", "حسن", "01005550111"),
    ("english", "اللغة الإنجليزية", "EN", "منى", "عادل", "01005550115"),
    ("science", "العلوم", "SCI", "سارة", "علي", "01005550116"),
    ("social", "الدراسات الاجتماعية", "SOC", "حسام", "نبيل", "01005550117"),
    ("physics", "الفيزياء", "PHY", "أحمد", "الشاذلي", "01005550112"),
    ("chemistry", "الكيمياء", "CHEM", "ريم", "فؤاد", "01005550118"),
    ("biology", "الأحياء", "BIO", "فاطمة", "أحمد", "01005550113"),
]

# (stage name, [(grade name, group names, subject keys for courses)])
STRUCTURE = [
    (
        "المرحلة الابتدائية",
        [
            ("الخامس الابتدائي", ["5ب-أ"], ["arabic", "math", "english", "science"]),
            ("السادس الابتدائي", ["6ب-أ"], ["arabic", "math", "english", "science", "social"]),
        ],
    ),
    (
        "المرحلة الإعدادية",
        [
            ("الأول الإعدادي", ["1ع-أ", "1ع-ب"], ["arabic", "math", "english", "science", "social"]),
            ("الثاني الإعدادي", ["2ع-أ"], ["arabic", "math", "english", "science", "social"]),
        ],
    ),
    (
        "المرحلة الثانوية",
        [
            (
                "الأول الثانوي",
                ["1ث-أ", "1ث-ب"],
                ["arabic", "math", "english", "physics", "chemistry", "biology"],
            ),
            ("الثاني الثانوي", ["2ث-أ"], ["arabic", "math", "english", "physics", "chemistry"]),
        ],
    ),
]

STUDENT_NAMES = [
    ("يوسف", "إبراهيم"), ("مريم", "عبد الله"), ("عمر", "السيد"), ("نور", "حسين"),
    ("كريم", "فتحي"), ("ليلى", "مسعود"), ("زياد", "رجب"), ("هدى", "الشريف"),
    ("أمير", "كمال"), ("رنا", "سامي"), ("ياسمين", "طه"), ("بشار", "عمران"),
    ("دينا", "خالد"), ("حمزة", "منصور"), ("سلمى", "جابر"), ("آدم", "ناصر"),
    ("حبيبة", "وليد"), ("سيف", "الدين"), ("جنى", "محمود"), ("طارق", "عزيز"),
    ("فرح", "سمير"), ("بلال", "حاتم"), ("ريم", "شوقي"), ("أنس", "فاروق"),
    ("لمى", "زكريا"), ("حسن", "بدوي"), ("تالا", "رامي"), ("إياد", "سليم"),
    ("مها", "النجار"), ("فارس", "الخطيب"), ("شهد", "عماد"), ("رامي", "توفيق"),
    ("دانا", "حلمي"), ("معاذ", "رضوان"), ("هنا", "قاسم"), ("وليد", "شعبان"),
    ("آية", "مصطفى"), ("نادر", "حبيب"), ("سما", "أيوب"), ("جاد", "سليمان"),
    ("رولا", "عثمان"), ("هادي", "مراد"), ("لينا", "فرحات"), ("سامر", "نعمة"),
    ("تيم", "الأسعد"), ("رغد", "حسيني"), ("كامل", "الزهراني"), ("منار", "الشامي"),
]

PARENT_NAMES = [
    ("خالد", "إبراهيم"), ("محمود", "السيد"), ("سامح", "فتحي"), ("وائل", "مسعود"),
    ("أشرف", "كمال"), ("تامر", "سامي"), ("هشام", "طه"), ("عمرو", "عمران"),
    ("نبيل", "خالد"), ("ماجد", "منصور"), ("عادل", "جابر"), ("رأفت", "ناصر"),
    ("إيهاب", "وليد"), ("حاتم", "الدين"), ("شريف", "محمود"), ("عصام", "عزيز"),
    ("بهاء", "سمير"), ("مدحت", "حاتم"), ("فؤاد", "شوقي"), ("سعد", "فاروق"),
    ("رضا", "زكريا"), ("جمال", "بدوي"), ("وليد", "رامي"), ("أسامة", "سليم"),
]

# Question banks: (bank name, subject key, grade name, teacher key,
# [(type, difficulty, topic, text, options[(text, correct)] | accepted, explanation)])
# Types: MCQ / TF / SHORT / ESSAY — every bank carries all four.
QUESTION_BANKS = [
    (
        "بنك أسئلة الرياضيات — الأول الثانوي",
        "math",
        "الأول الثانوي",
        [
            ("MCQ", "EASY", "المعادلات الخطية", "ما حل المعادلة 2x + 4 = 10؟",
             [("x = 2", False), ("x = 3", True), ("x = 4", False), ("x = 5", False)],
             "نطرح 4 من الطرفين: 2x = 6، ثم نقسم على 2 فيكون x = 3."),
            ("MCQ", "EASY", "الأسس", "ما ناتج 5²؟",
             [("10", False), ("20", False), ("25", True), ("50", False)],
             "5² تعني 5 × 5 = 25."),
            ("MCQ", "MEDIUM", "الدوال", "إذا كانت f(x) = x² - 3x فإن f(4) تساوي؟",
             [("4", True), ("8", False), ("12", False), ("28", False)],
             "f(4) = 16 - 12 = 4."),
            ("TF", "EASY", "المعادلات الخطية", "المعادلة x + 3 = 5 لها حل وحيد هو x = 2.",
             [("صح", True), ("خطأ", False)],
             "بطرح 3 من الطرفين نحصل على x = 2 وهو الحل الوحيد."),
            ("TF", "MEDIUM", "الهندسة", "مجموع قياسات زوايا المثلث يساوي 180 درجة دائمًا.",
             [("صح", True), ("خطأ", False)],
             "قاعدة ثابتة في الهندسة الإقليدية."),
            ("SHORT", "EASY", "الجذور", "ما الجذر التربيعي للعدد 16؟",
             ["4", "أربعة"], "4 × 4 = 16."),
            ("SHORT", "MEDIUM", "المتتابعات", "ما الحد التالي في المتتابعة: 2، 5، 8، 11، …؟",
             ["14"], "متتابعة حسابية أساسها 3، فالحد التالي 11 + 3 = 14."),
            ("ESSAY", "MEDIUM", "المعادلات الخطية",
             "اشرح خطوات حل المعادلة 3x - 7 = 11 مع ذكر سبب كل خطوة.",
             None, "نضيف 7 للطرفين: 3x = 18، ثم نقسم على 3: x = 6."),
        ],
    ),
    (
        "بنك أسئلة الفيزياء — الأول الثانوي",
        "physics",
        "الأول الثانوي",
        [
            ("MCQ", "EASY", "الحركة", "وحدة قياس السرعة في النظام الدولي هي؟",
             [("متر/ثانية", True), ("كيلومتر", False), ("نيوتن", False), ("جول", False)],
             "السرعة = المسافة ÷ الزمن، ووحدتها متر/ثانية."),
            ("MCQ", "MEDIUM", "قوانين نيوتن", "جسم كتلته 2 كجم تؤثر عليه قوة 10 نيوتن، فما عجلته؟",
             [("2 م/ث²", False), ("5 م/ث²", True), ("10 م/ث²", False), ("20 م/ث²", False)],
             "العجلة = القوة ÷ الكتلة = 10 ÷ 2 = 5 م/ث²."),
            ("MCQ", "EASY", "الطاقة", "أي مما يلي يُعد صورة من صور الطاقة؟",
             [("الكتلة", False), ("الحرارة", True), ("الطول", False), ("الزمن", False)],
             "الحرارة صورة من صور الطاقة."),
            ("TF", "EASY", "الحركة", "العجلة هي معدل تغير السرعة بالنسبة للزمن.",
             [("صح", True), ("خطأ", False)], "هذا هو تعريف العجلة."),
            ("TF", "MEDIUM", "قوانين نيوتن", "لكل فعل رد فعل مساوٍ له في المقدار ومضاد في الاتجاه.",
             [("صح", True), ("خطأ", False)], "قانون نيوتن الثالث."),
            ("SHORT", "EASY", "الحركة", "سيارة قطعت 100 متر في 20 ثانية، ما سرعتها بالمتر/ثانية؟",
             ["5", "٥"], "السرعة = 100 ÷ 20 = 5 م/ث."),
            ("SHORT", "MEDIUM", "الكثافة", "ما وحدة قياس الكثافة في النظام الدولي؟",
             ["كجم/م3", "كجم/م³", "كيلوجرام لكل متر مكعب"], "الكثافة = الكتلة ÷ الحجم."),
            ("ESSAY", "HARD", "قوانين نيوتن",
             "اشرح بمثال من حياتك اليومية كيف يظهر قانون نيوتن الأول (القصور الذاتي).",
             None, "مثال: اندفاع الركاب للأمام عند توقف السيارة فجأة."),
        ],
    ),
    (
        "بنك أسئلة اللغة العربية — الأول الثانوي",
        "arabic",
        "الأول الثانوي",
        [
            ("MCQ", "EASY", "النحو", "في جملة «العلمُ نورٌ» كلمة «نورٌ» تعرب؟",
             [("مبتدأ", False), ("خبر", True), ("فاعل", False), ("مفعول به", False)],
             "«العلم» مبتدأ و«نور» خبر مرفوع."),
            ("MCQ", "MEDIUM", "النحو", "أي الجمل التالية تحتوي على مفعول مطلق؟",
             [("قرأت الكتابَ", False), ("اجتهد الطالبُ اجتهادًا", True),
              ("ذهبنا إلى المدرسة", False), ("الجوُّ صافٍ", False)],
             "«اجتهادًا» مصدر من لفظ الفعل، فهو مفعول مطلق."),
            ("MCQ", "EASY", "البلاغة", "«الوقت كالسيف» هذا الأسلوب يسمى؟",
             [("استعارة", False), ("تشبيه", True), ("كناية", False), ("مجاز مرسل", False)],
             "وجود أداة التشبيه «الكاف» يجعله تشبيهًا."),
            ("TF", "EASY", "النحو", "الفاعل دائمًا مرفوع.",
             [("صح", True), ("خطأ", False)], "الفاعل حكمه الرفع دائمًا."),
            ("TF", "MEDIUM", "الصرف", "كلمة «مدرسة» اسم مكان على وزن «مَفْعَلة».",
             [("صح", True), ("خطأ", False)], "مدرسة من درس، وهي اسم مكان."),
            ("SHORT", "EASY", "النحو", "ما جمع كلمة «كتاب»؟",
             ["كتب", "كُتُب"], "جمع تكسير: كُتُب."),
            ("SHORT", "MEDIUM", "الإملاء", "اكتب كلمة «مسؤول» بصورة صحيحة إملائيًا.",
             ["مسؤول"], "الهمزة على واو لأنها مضمومة وما قبلها ساكن."),
            ("ESSAY", "MEDIUM", "التعبير",
             "اكتب فقرة من خمسة أسطر عن أهمية القراءة في بناء شخصية الطالب.",
             None, "يُراعى وضوح الفكرة وسلامة اللغة وترابط الجمل."),
        ],
    ),
    (
        "بنك أسئلة اللغة الإنجليزية — الأول الإعدادي",
        "english",
        "الأول الإعدادي",
        [
            ("MCQ", "EASY", "Grammar", "She ___ to school every day.",
             [("go", False), ("goes", True), ("going", False), ("gone", False)],
             "With he/she/it we add -s/-es: goes."),
            ("MCQ", "EASY", "Vocabulary", "The opposite of 'hot' is ___.",
             [("warm", False), ("cold", True), ("big", False), ("fast", False)],
             "Hot × cold."),
            ("MCQ", "MEDIUM", "Grammar", "They ___ playing football now.",
             [("is", False), ("am", False), ("are", True), ("be", False)],
             "Present continuous with 'they' takes 'are'."),
            ("TF", "EASY", "Grammar", "'He don't like tea' is a correct sentence.",
             [("صح", False), ("خطأ", True)], "Correct form: He doesn't like tea."),
            ("TF", "EASY", "Vocabulary", "A library is a place where you borrow books.",
             [("صح", True), ("خطأ", False)], "Yes, you borrow books from a library."),
            ("SHORT", "EASY", "Vocabulary", "Write the plural of 'child'.",
             ["children"], "Child → children (irregular plural)."),
            ("SHORT", "MEDIUM", "Grammar", "Complete: I have lived here ___ 2020. (since/for)",
             ["since"], "Since + point in time."),
            ("ESSAY", "MEDIUM", "Writing",
             "Write five sentences about your school day.",
             None, "Clear ideas, correct present simple, good punctuation."),
        ],
    ),
]


def _academic_year_for(today: date):
    """(name, start, end) of the school year containing/upcoming for today."""
    if today.month >= 9:
        start_year = today.year
    elif today.month <= 6:
        start_year = today.year - 1
    else:  # Jul/Aug: seed the year about to start
        start_year = today.year
    return (
        f"{start_year}/{start_year + 1}",
        date(start_year, 9, 1),
        date(start_year + 1, 6, 30),
    )


class Command(BaseCommand):
    help = "Seed «مدارس النور الأهلية» demo school (slug demo-noor). Idempotent."

    def add_arguments(self, parser):
        add_seed_guard_arguments(parser)
        parser.add_argument(
            "--confirm",
            action="store_true",
            help="Required with --refresh when DEBUG=False (destructive).",
        )
        parser.add_argument(
            "--refresh",
            action="store_true",
            help="Delete ONLY the demo-noor tenant and rebuild it fresh.",
        )

    def handle(self, *args, **options):
        # Guard first: a refused run must not write (or delete) anything.
        enforce_seed_guard(
            allow_flag=options["allow_demo_seed"],
            destructive=options["refresh"],
            confirm=options["confirm"],
        )
        # Validates any operator-supplied passwords before any write.
        self.credentials = SeedCredentials(
            roles=("OWNER", "ADMIN", "TEACHER", "STUDENT", "PARENT")
        )
        existing = Tenant.objects.filter(slug=DEMO_SLUG).first()
        if existing is not None and DEMO_MARKER not in (existing.internal_notes or ""):
            raise CommandError(
                f"Slug '{DEMO_SLUG}' is taken by a tenant that is not this demo "
                f"('{existing.name}'). Refusing to touch it."
            )
        if existing is not None and not options["refresh"]:
            rotated = 0
            with transaction.atomic():
                self._ensure_subscription(existing)
                if options["rotate_passwords"]:
                    self._repair_existing_demo(existing)
                    rotated = rotate_passwords(
                        User.objects.filter(tenant=existing).order_by("role", "id"),
                        self.credentials,
                    )
            if rotated:
                self.stdout.write(
                    self.style.WARNING(
                        f"Demo school already exists — rotated passwords for "
                        f"{rotated} accounts (sessions revoked)."
                    )
                )
            else:
                self.stdout.write(
                    self.style.WARNING(
                        "Demo school already exists — passwords unchanged, no "
                        "credentials printed (use --rotate-passwords to issue "
                        "fresh ones, or --refresh to rebuild)."
                    )
                )
            self._print_summary(existing, self.credentials if rotated else None)
            return
        self._preflight(existing)
        with transaction.atomic():
            if existing is not None:
                delete_tenant_completely(existing)
                self.stdout.write(self.style.WARNING("Deleted previous demo-noor tenant."))
            tenant = self._build()
        self._print_summary(tenant, self.credentials)

    # ------------------------------------------------------------------
    def _preflight(self, existing):
        """Abort if demo identifiers belong to a different tenant."""
        phones = [ADMIN_PHONE] + [s[5] for s in SUBJECTS] + [
            f"010055502{i:02d}" for i in range(1, len(PARENT_NAMES) + 1)
        ]
        codes = [f"NOOR-{1001 + i}" for i in range(len(STUDENT_NAMES))]
        clash = User.objects.filter(phone__in=phones) | User.objects.filter(
            student_code__in=codes
        ) | User.objects.filter(email=OWNER_EMAIL)
        if existing is not None:
            clash = clash.exclude(tenant=existing)
        clash = clash.select_related("tenant").first()
        if clash is not None:
            raise CommandError(
                f"Demo identifier already used by another tenant "
                f"('{clash.tenant.name if clash.tenant else 'platform'}'). Aborting."
            )

    def _repair_existing_demo(self, tenant):
        """Restore demo usability during explicit password rotation.

        Rotation is the operator's deliberate "make the demo logins work
        again" action, so it also repairs the states that otherwise make
        a rotated password useless: deactivated demo users, a stale 2FA
        enrollment nobody can complete, a disabled public page, or a
        missing hero account. Only the marker-verified demo tenant is
        touched; existing demo data is preserved (no refresh/rebuild).
        """
        settings_data = dict(tenant.settings or {})
        public_site = dict(settings_data.get("public_site") or {})
        public_site["enabled"] = True
        settings_data["public_site"] = public_site
        tenant.settings = settings_data
        tenant.save(update_fields=["settings", "updated_at"])

        User.objects.filter(tenant=tenant).update(
            is_active=True,
            two_factor_enabled=False,
            two_factor_secret="",
            two_factor_recovery_codes=[],
        )

        heroes = [
            # (lookup, role, create kwargs)
            (
                {"email": OWNER_EMAIL},
                User.Role.OWNER,
                {"email": OWNER_EMAIL, "first_name": "عمر", "last_name": "النور"},
            ),
            (
                {"phone": ADMIN_PHONE},
                User.Role.ADMIN,
                {
                    "email": None,
                    "phone": ADMIN_PHONE,
                    "first_name": "هبة",
                    "last_name": "الشرقاوي",
                },
            ),
            (
                {"phone": HERO_TEACHER_PHONE},
                User.Role.TEACHER,
                {
                    "email": None,
                    "phone": HERO_TEACHER_PHONE,
                    "first_name": "محمد",
                    "last_name": "حسن",
                },
            ),
            (
                {"student_code": "NOOR-1002"},
                User.Role.STUDENT,
                {
                    "email": None,
                    "student_code": "NOOR-1002",
                    "first_name": "مريم",
                    "last_name": "عبد الله",
                },
            ),
            (
                {"phone": HERO_PARENT_PHONE},
                User.Role.PARENT,
                {
                    "email": None,
                    "phone": HERO_PARENT_PHONE,
                    "first_name": "خالد",
                    "last_name": "إبراهيم",
                },
            ),
        ]
        repaired = {}
        for lookup, role, create_kwargs in heroes:
            user = User.objects.filter(**lookup).first()
            if user is not None and user.tenant_id != tenant.id:
                raise CommandError(
                    "Demo hero identifier already used by another tenant. Aborting."
                )
            if user is None:
                # Unusable password until rotate_passwords runs immediately
                # after this repair in the same transaction.
                user = User.objects.create_user(
                    password=None, tenant=tenant, role=role, **create_kwargs
                )
            elif user.role != role or not user.is_active:
                user.role = role
                user.is_active = True
                user.save(update_fields=["role", "is_active", "updated_at"])
            repaired[role] = user

        ParentChild.objects.get_or_create(
            tenant=tenant,
            parent=repaired[User.Role.PARENT],
            student=repaired[User.Role.STUDENT],
            defaults={
                "relationship": ParentChild.Relationship.FATHER,
                "is_primary": True,
            },
        )

    def _ensure_subscription(self, tenant):
        from apps.billing.default_plans import ensure_default_plans
        from apps.billing.services import assign_plan

        ensure_default_plans()
        assign_plan(tenant, "pro", status="ACTIVE", period_days=365 * 5)
        # ensure_default_plans() reconciles subscription-less tenants
        # to a starter trial in the DB — refresh before deciding, or
        # the in-memory ACTIVE status would mask the flip to TRIAL.
        tenant.refresh_from_db()
        if tenant.status != Tenant.Status.ACTIVE or tenant.trial_ends_at is not None:
            tenant.status = Tenant.Status.ACTIVE
            tenant.trial_ends_at = None
            tenant.save(update_fields=["status", "trial_ends_at", "updated_at"])

    # ------------------------------------------------------------------
    def _build(self):
        today = timezone.localdate()
        self.now = timezone.now()
        self.today = today
        tenant = Tenant.objects.create(
            name=DEMO_NAME,
            slug=DEMO_SLUG,
            status=Tenant.Status.ACTIVE,
            contact_email="info@demo-noor.school",
            primary_color="#2563EB",
            accent_color="#7C3AED",
            internal_notes=f"{DEMO_MARKER} — demo tenant, safe to --refresh.",
            trial_ends_at=None,
            settings={
                "finance_policy": {"currency": "EGP"},
                "public_site": {
                    "enabled": True,
                    "tagline": "نورٌ يهدي… وعلمٌ يبني المستقبل",
                    "about": (
                        "مدارس النور الأهلية: بيئة تعليمية آمنة ومحفّزة من المرحلة "
                        "الابتدائية حتى الثانوية، تجمع الطلاب والمعلمين وأولياء "
                        "الأمور في منصة واحدة لمتابعة الحضور والاختبارات والمصروفات."
                    ),
                    "phone": "+20 100 555 0101",
                    "address": "مدينة نصر، القاهرة، مصر",
                    "show_classes": True,
                    "announcements": [
                        {"title": "اجتماع أولياء الأمور", "detail": "الخميس القادم · 5 مساءً"},
                        {"title": "بدء اختبارات الشهر", "detail": "الأسبوع المقبل"},
                        {"title": "يوم النشاط الرياضي", "detail": "الأربعاء · في الفناء"},
                    ],
                    "staff": [
                        {"name": "أ. محمد حسن", "role": "معلم الرياضيات"},
                        {"name": "أ. أحمد الشاذلي", "role": "معلم الفيزياء"},
                        {"name": "أ. فاطمة أحمد", "role": "معلمة الأحياء"},
                    ],
                }
            },
        )
        self.tenant = tenant
        self._ensure_subscription(tenant)
        self._build_users()
        self._build_structure()
        self._build_people()
        self._build_timetable()
        self._build_attendance()
        self._build_content()
        banks = self._build_questions()
        self._build_exams(banks)
        self._build_fees()
        self._build_announcements_and_messages()
        self._build_homework()
        self._build_notifications()
        return tenant

    def _build_users(self):
        t = self.tenant
        self.owner = User.objects.create_user(
            email=OWNER_EMAIL,
            password=self.credentials.password_for("OWNER", OWNER_EMAIL), tenant=t,
            role=User.Role.OWNER, first_name="عمر", last_name="النور",
        )
        self.admin = User.objects.create_user(
            email=None, tenant=t, phone=ADMIN_PHONE,
            password=self.credentials.password_for("ADMIN", ADMIN_PHONE),
            role=User.Role.ADMIN, first_name="هبة", last_name="الشرقاوي",
        )
        self.teachers = {}
        for key, _name, _code, first, last, phone in SUBJECTS:
            self.teachers[key] = User.objects.create_user(
                email=None, tenant=t, phone=phone,
                password=self.credentials.password_for("TEACHER", phone),
                role=User.Role.TEACHER, first_name=first, last_name=last,
            )
        self.parents = []
        for i, (first, last) in enumerate(PARENT_NAMES, start=1):
            self.parents.append(
                User.objects.create_user(
                    email=None, tenant=t,
                    password=self.credentials.password_for(
                        "PARENT", f"010055502{i:02d}"
                    ),
                    phone=f"010055502{i:02d}", role=User.Role.PARENT,
                    first_name=first, last_name=last,
                )
            )
        self.students = []
        for i, (first, last) in enumerate(STUDENT_NAMES):
            parent = self.parents[i // 2]
            self.students.append(
                User.objects.create_user(
                    email=None, tenant=t,
                    password=self.credentials.password_for(
                        "STUDENT", f"NOOR-{1001 + i}"
                    ),
                    role=User.Role.STUDENT, first_name=first, last_name=last,
                    student_code=f"NOOR-{1001 + i}",
                    parent_name=f"{parent.first_name} {parent.last_name}",
                    parent_phone=parent.phone,
                )
            )
        # Each parent linked to two children (siblings in the demo story).
        for i, student in enumerate(self.students):
            ParentChild.objects.create(
                tenant=t, parent=self.parents[i // 2], student=student,
                relationship=ParentChild.Relationship.FATHER, is_primary=True,
            )

    def _build_structure(self):
        t, today = self.tenant, self.today
        year_name, y_start, y_end = _academic_year_for(today)
        self.year = AcademicYear.objects.create(
            tenant=t, name=year_name, start_date=y_start, end_date=y_end, is_active=True
        )
        self.year.activate()
        self.term1 = Term.objects.create(
            tenant=t, academic_year=self.year, name="الفصل الدراسي الأول",
            start_date=y_start, end_date=date(y_start.year + 1, 1, 15), order=1,
        )
        self.term2 = Term.objects.create(
            tenant=t, academic_year=self.year, name="الفصل الدراسي الثاني",
            start_date=date(y_start.year + 1, 1, 20), end_date=y_end, order=2,
        )
        self.subjects = {
            key: Subject.objects.create(tenant=t, name=name, code=code)
            for key, name, code, *_ in SUBJECTS
        }
        self.grades, self.groups, self.courses = {}, {}, {}
        for stage_order, (stage_name, grades) in enumerate(STRUCTURE, start=1):
            stage = Stage.objects.create(tenant=t, name=stage_name, order=stage_order)
            for grade_order, (grade_name, group_names, subject_keys) in enumerate(grades, 1):
                grade = Grade.objects.create(
                    tenant=t, stage=stage, name=grade_name, order=grade_order
                )
                self.grades[grade_name] = grade
                for group_name in group_names:
                    self.groups[group_name] = Group.objects.create(
                        tenant=t, grade=grade, academic_year=self.year,
                        name=group_name, capacity=30,
                    )
                for key in subject_keys:
                    self.courses[(grade_name, key)] = Course.objects.create(
                        tenant=t, subject=self.subjects[key], grade=grade,
                        academic_year=self.year, term=self.term1,
                        name=f"{self.subjects[key].name} — {grade_name}",
                        description=f"مقرر {self.subjects[key].name} لطلاب {grade_name}.",
                    )
        # Chapters/lessons for the hero courses (الأول الثانوي + إنجليزي إعدادي).
        chapters = {
            ("الأول الثانوي", "math"): [("الجبر والدوّال", ["المعادلات الخطية", "الدوال وخواصها"]),
                                        ("الهندسة التحليلية", ["الميل والخط المستقيم", "المسافة بين نقطتين"])],
            ("الأول الثانوي", "physics"): [("الحركة", ["السرعة والعجلة", "معادلات الحركة"]),
                                           ("قوانين نيوتن", ["القانون الأول والثاني", "القانون الثالث"])],
            ("الأول الثانوي", "arabic"): [("النحو", ["الجملة الاسمية", "المفعول المطلق"]),
                                          ("البلاغة", ["التشبيه", "الاستعارة"])],
            ("الأول الثانوي", "biology"): [("الخلية", ["تركيب الخلية", "الانقسام الخلوي"]),
                                           ("الوراثة", ["مقدمة في الوراثة", "قوانين مندل"])],
            ("الأول الإعدادي", "english"): [("Unit 1: At School", ["Vocabulary", "Present Simple"]),
                                            ("Unit 2: My Day", ["Daily Routines", "Writing"])],
        }
        for course_key, chapter_list in chapters.items():
            course = self.courses[course_key]
            for ci, (chapter_name, lessons) in enumerate(chapter_list, start=1):
                chapter = Chapter.objects.create(
                    tenant=t, course=course, name=chapter_name, order=ci
                )
                for li, lesson_name in enumerate(lessons, start=1):
                    Lesson.objects.create(
                        tenant=t, chapter=chapter, name=lesson_name, order=li
                    )

    def _build_people(self):
        t = self.tenant
        # 8 groups x 6 students. Hero cohort first: students 0-5 in
        # 1ث-أ (hero NOOR-1001), 6-11 in 1ث-ب, then 1ع-أ/1ع-ب, rest.
        order = ["1ث-أ", "1ث-ب", "1ع-أ", "1ع-ب", "2ث-أ", "2ع-أ", "6ب-أ", "5ب-أ"]
        self.group_students = {name: [] for name in self.groups}
        for i, student in enumerate(self.students):
            group = self.groups[order[i // 6]]
            self.group_students[order[i // 6]].append(student)
            Enrollment.objects.create(
                tenant=t, student=student, group=group,
                academic_year=self.year, status=Enrollment.Status.ACTIVE,
            )
        for (grade_name, key), course in self.courses.items():
            assignment = TeacherAssignment.objects.create(
                tenant=t, teacher=self.teachers[key], course=course
            )
            grade_groups = [
                g for g in self.groups.values() if g.grade_id == self.grades[grade_name].id
            ]
            if len(grade_groups) > 1:
                assignment.groups.set(grade_groups)

    # Sun..Thu school week. TimetableSlot.weekday is Python weekday()
    # (Mon=0 .. Sun=6); GroupSchedule.weekday is Sun=0 .. Sat=6.
    SCHOOL_DAYS_PY = [6, 0, 1, 2, 3]
    PERIODS = [
        (time(8, 0), time(8, 45)), (time(8, 50), time(9, 35)),
        (time(9, 40), time(10, 25)), (time(10, 45), time(11, 30)),
        (time(11, 35), time(12, 20)), (time(12, 25), time(13, 10)),
    ]

    def _build_timetable(self):
        t = self.tenant
        busy = set()  # (teacher_id, weekday, period) — no double-booking
        slots = []
        grade_subjects = {}
        for grade_name, key in self.courses:
            grade_subjects.setdefault(grade_name, []).append(key)
        for gi, (group_name, group) in enumerate(self.groups.items()):
            grade_name = group.grade.name
            keys = grade_subjects[grade_name]
            periods = 6 if group_name in ("1ث-أ", "1ث-ب") else 5
            for day_i, weekday in enumerate(self.SCHOOL_DAYS_PY):
                for period in range(periods):
                    # Rotate subjects; on a teacher clash take the next
                    # subject whose teacher is free that period.
                    for offset in range(len(keys)):
                        key = keys[(gi + day_i * 2 + period + offset) % len(keys)]
                        teacher = self.teachers[key]
                        if (teacher.id, weekday, period) not in busy:
                            break
                    else:
                        continue
                    busy.add((teacher.id, weekday, period))
                    start, end = self.PERIODS[period]
                    slots.append(TimetableSlot(
                        tenant=t, group=group,
                        course=self.courses[(grade_name, key)], teacher=teacher,
                        weekday=weekday, start_time=start, end_time=end,
                        room=f"قاعة {gi + 1}",
                    ))
        TimetableSlot.objects.bulk_create(slots)
        # Attendance-taking schedule (GroupSchedule Sun=0 convention).
        for group_name in ("1ث-أ", "1ث-ب", "1ع-أ", "1ع-ب"):
            for weekday in range(5):  # Sun..Thu
                GroupSchedule.objects.create(
                    tenant=t, group=self.groups[group_name], weekday=weekday,
                    start_time=time(8, 0), end_time=time(8, 45),
                    teacher=self.teachers["math"], created_by=self.admin,
                )

    def _school_days_back(self, count):
        days, cursor = [], self.today - timedelta(days=1)
        while len(days) < count:
            if cursor.weekday() not in (4, 5):  # skip Fri/Sat
                days.append(cursor)
            cursor -= timedelta(days=1)
        return list(reversed(days))

    def _build_attendance(self):
        t = self.tenant
        hero_group = "1ث-أ"
        for group_name in ("1ث-أ", "1ث-ب", "1ع-أ", "5ب-أ"):
            students = self.group_students[group_name]
            teacher = self.teachers["math"] if "ث" in group_name else self.teachers["arabic"]
            for day_i, day in enumerate(self._school_days_back(10)):
                session = AttendanceSession.objects.create(
                    tenant=t, group=self.groups[group_name], teacher=teacher,
                    date=day, start_time=time(8, 0), end_time=time(8, 45),
                    status=AttendanceSession.Status.CLOSED,
                    opened_at=timezone.make_aware(
                        timezone.datetime.combine(day, time(8, 2))
                    ),
                    closed_at=timezone.make_aware(
                        timezone.datetime.combine(day, time(8, 50))
                    ),
                    created_by=teacher,
                )
                for si, student in enumerate(students):
                    status = AttendanceRecord.Status.PRESENT
                    if group_name == hero_group and si == 5 and day_i % 3 != 0:
                        status = AttendanceRecord.Status.ABSENT  # at-risk student
                    elif (si + day_i) % 11 == 5:
                        status = AttendanceRecord.Status.LATE
                    elif (si * 3 + day_i) % 17 == 9:
                        status = AttendanceRecord.Status.ABSENT
                    elif (si + day_i * 2) % 23 == 7:
                        status = AttendanceRecord.Status.EXCUSED
                    AttendanceRecord.objects.create(
                        tenant=t, session=session, student=student, status=status,
                        check_in_method=AttendanceRecord.Method.MANUAL
                        if status != AttendanceRecord.Status.ABSENT
                        else AttendanceRecord.Method.AUTO,
                        marked_by=teacher,
                        notes="بعذر طبي معتمد" if status == "EXCUSED" else "",
                    )
        # Today's session for the hero group, open for live marking.
        session = AttendanceSession.objects.create(
            tenant=t, group=self.groups[hero_group], teacher=self.teachers["math"],
            date=self.today, start_time=time(8, 0), end_time=time(8, 45),
            status=AttendanceSession.Status.OPEN, opened_at=self.now,
            created_by=self.teachers["math"],
        )
        for si, student in enumerate(self.group_students[hero_group]):
            AttendanceRecord.objects.create(
                tenant=t, session=session, student=student,
                status=AttendanceRecord.Status.PRESENT if si < 4
                else AttendanceRecord.Status.LATE if si == 4
                else AttendanceRecord.Status.ABSENT,
                check_in_method=AttendanceRecord.Method.QR,
                marked_by=self.teachers["math"],
            )
        # Absence excuses: pending / approved / rejected.
        hero_parent = self.parents[0]
        AbsenceExcuse.objects.create(
            tenant=t, parent=hero_parent, student=self.students[1],
            date_from=self.today - timedelta(days=2), date_to=self.today - timedelta(days=2),
            reason="موعد طبيب أسنان — تقرير مرفق لدى الإدارة.",
            status=AbsenceExcuse.Status.PENDING,
        )
        AbsenceExcuse.objects.create(
            tenant=t, parent=self.parents[2], student=self.students[5],
            date_from=self.today - timedelta(days=6), date_to=self.today - timedelta(days=5),
            reason="نزلة برد شديدة، وراحة طبية يومين.",
            status=AbsenceExcuse.Status.APPROVED, reviewed_by=self.admin,
            reviewed_at=self.now - timedelta(days=5), review_note="تم الاعتماد.",
        )
        AbsenceExcuse.objects.create(
            tenant=t, parent=self.parents[1], student=self.students[3],
            date_from=self.today - timedelta(days=9), date_to=self.today - timedelta(days=9),
            reason="ظروف عائلية.",
            status=AbsenceExcuse.Status.REJECTED, reviewed_by=self.admin,
            reviewed_at=self.now - timedelta(days=8),
            review_note="يُرجى إرفاق مستند داعم.",
        )

    def _build_content(self):
        t = self.tenant
        # (title, type, course_key, description, body)
        items = [
            ("مذكرة الجبر — الفصل الأول", "TEXT", ("الأول الثانوي", "math"),
             "شرح مبسط للمعادلات الخطية والدوال مع تدريبات محلولة خطوة بخطوة.",
             "المعادلة الخطية في متغير واحد تُحل بعزل المتغير في طرف واحد.\n"
             "مثال: 2x + 4 = 10 ← 2x = 6 ← x = 3.\n"
             "الدالة f(x) = x² - 3x تعني أن كل قيمة لـx تقابلها قيمة واحدة فقط.\n"
             "تدريب: احسب f(4) ثم تحقق بالتعويض في المعادلة الأصلية."),
            ("شرح مرئي — المعادلات الخطية", "EXTERNAL_LINK", ("الأول الثانوي", "math"),
             "فيديو خارجي يشرح حل المعادلات الخطية بأمثلة متدرجة.",
             "شاهد الشرح ثم حل التدريبات في مذكرة الجبر."),
            ("ملخص قوانين نيوتن الثلاثة", "SUMMARY", ("الأول الثانوي", "physics"),
             "ملخص من صفحة واحدة لقوانين نيوتن مع أمثلة تطبيقية.",
             "الأول: الجسم الساكن يبقى ساكنًا ما لم تؤثر عليه قوة محصلة.\n"
             "الثاني: القوة = الكتلة × العجلة (F = ma).\n"
             "الثالث: لكل فعل رد فعل مساوٍ في المقدار ومضاد في الاتجاه."),
            ("شرح درس الحركة — السرعة والعجلة", "LESSON_EXPLANATION",
             ("الأول الثانوي", "physics"),
             "شرح درس الحركة: المسافة والإزاحة والسرعة والعجلة.",
             "السرعة = المسافة ÷ الزمن، ووحدتها متر/ثانية.\n"
             "العجلة = التغير في السرعة ÷ الزمن.\n"
             "مثال: سيارة قطعت 100 متر في 20 ثانية، سرعتها 5 م/ث."),
            ("مقدمة في النحو العربي", "TEXT", ("الأول الثانوي", "arabic"),
             "الجملة الاسمية: المبتدأ والخبر وأنواع الخبر.",
             "في جملة «العلمُ نورٌ»: العلم مبتدأ مرفوع، ونور خبر مرفوع.\n"
             "الخبر قد يكون مفردًا أو جملة أو شبه جملة."),
            ("ملخص وحدة الخلية", "SUMMARY", ("الأول الثانوي", "biology"),
             "الخلية وحدة بناء الكائن الحي: الغشاء والسيتوبلازم والنواة.",
             "الغشاء الخلوي ينظم دخول المواد وخروجها.\n"
             "النواة تحمل المادة الوراثية وتتحكم في أنشطة الخلية.\n"
             "الميتوكوندريا تنتج الطاقة اللازمة للخلية."),
            ("Unit 1 Vocabulary List", "TEXT", ("الأول الإعدادي", "english"),
             "Key words for Unit 1 with Arabic meanings and examples.",
             "library = مكتبة — I borrow books from the library.\n"
             "subject = مادة دراسية — My favourite subject is English.\n"
             "timetable = جدول حصص — Check your timetable every morning."),
            ("Present Simple — شرح وتدريبات", "LESSON_EXPLANATION",
             ("الأول الإعدادي", "english"),
             "Present simple rules with he/she/it and daily routines.",
             "She goes to school every day. (he/she/it + verb-s)\n"
             "They are playing football now. (present continuous)\n"
             "Write five sentences about your school day."),
            ("تدريبات إضافية — الكسور", "TEXT", ("الخامس الابتدائي", "math"),
             "عشرون تدريبًا متدرجًا على جمع وطرح الكسور.",
             "لجمع كسرين وحّد المقامات أولًا: 1/2 + 1/4 = 2/4 + 1/4 = 3/4.\n"
             "تدريب: 2/3 - 1/6 = ؟ ثم بسّط الناتج."),
            ("خريطة مصر الطبيعية — نشاط", "CHAPTER_RESOURCE",
             ("الأول الإعدادي", "social"),
             "نشاط تفاعلي لتحديد المظاهر الطبيعية على الخريطة.",
             "حدد على الخريطة: نهر النيل، البحر الأحمر، البحر المتوسط، "
             "وصحراء مصر الغربية، ثم اكتب أهمية كل مظهر."),
            ("ملخص العلوم — المادة وخواصها", "SUMMARY", ("السادس الابتدائي", "science"),
             "حالات المادة الثلاث وخواص كل حالة بأمثلة من الحياة.",
             "الصلبة لها شكل وحجم ثابتان، والسائلة لها حجم ثابت وشكل متغير، "
             "والغازية تنتشر لتملأ الحيز المتاح."),
            ("مراجعة الكيمياء — مقدمة", "TEXT", ("الثاني الثانوي", "chemistry"),
             "مدخل لدراسة المادة والتغيرات الكيميائية.",
             "التغير الكيميائي ينتج مواد جديدة بخواص مختلفة، "
             "مثل احتراق الورق وصدأ الحديد."),
        ]
        for title, ctype, course_key, description, body in items:
            course = self.courses[course_key]
            Content.objects.create(
                tenant=t, title=title, content_type=ctype, course=course,
                grade=course.grade, subject=course.subject,
                academic_year=self.year, term=self.term1, is_published=True,
                description=description,
                text_body=body,
                external_url="https://www.khanacademy.org/math/algebra"
                if ctype == "EXTERNAL_LINK" else "",
                created_by=self.teachers[course_key[1]],
            )
        # One unpublished draft so staff screens show the draft state;
        # students must never see it (is_published=False).
        draft_course = self.courses[("الأول الثانوي", "math")]
        Content.objects.create(
            tenant=t, title="مسودة: تدريبات الهندسة التحليلية", content_type="TEXT",
            course=draft_course, grade=draft_course.grade,
            subject=draft_course.subject, academic_year=self.year, term=self.term1,
            is_published=False, description="مسودة قيد الإعداد — غير منشورة للطلاب.",
            text_body="تدريبات على الميل والخط المستقيم (قيد المراجعة).",
            created_by=self.teachers["math"],
        )

    def _build_questions(self):
        t = self.tenant
        type_map = {
            "MCQ": Question.QuestionType.MCQ, "TF": Question.QuestionType.TRUE_FALSE,
            "SHORT": Question.QuestionType.SHORT_ANSWER, "ESSAY": Question.QuestionType.ESSAY,
        }
        banks = {}
        for bank_name, subject_key, grade_name, questions in QUESTION_BANKS:
            bank = QuestionBank.objects.create(
                tenant=t, name=bank_name, subject=self.subjects[subject_key],
                grade=self.grades[grade_name], created_by=self.teachers[subject_key],
                description="أسئلة معتمدة جاهزة للاستخدام في الاختبارات.",
            )
            created = []
            for qtype, difficulty, topic, text, payload, explanation in questions:
                question = Question.objects.create(
                    tenant=t, bank=bank, text=text, question_type=type_map[qtype],
                    difficulty=difficulty, topic=topic, points=Decimal("2.00"),
                    explanation=explanation,
                    accepted_answers=payload if qtype == "SHORT" else [],
                    review_status=Question.ReviewStatus.APPROVED,
                    reviewed_by=self.owner, reviewed_at=self.now - timedelta(days=20),
                    created_by=self.teachers[subject_key],
                )
                if qtype in ("MCQ", "TF"):
                    for oi, (opt_text, correct) in enumerate(payload, start=1):
                        QuestionOption.objects.create(
                            tenant=t, question=question, text=opt_text,
                            is_correct=correct, order=oi,
                        )
                created.append(question)
            banks[subject_key] = (bank, created)
        # Two pending questions so the review queue is alive in the demo.
        for text in ("ما ناتج 7 × 8؟", "ما قيمة x في المعادلة x/3 = 9؟"):
            Question.objects.create(
                tenant=t, bank=banks["math"][0], text=text,
                question_type=Question.QuestionType.SHORT_ANSWER,
                difficulty=Question.Difficulty.EASY, topic="تدريبات",
                points=Decimal("2.00"), accepted_answers=["56"] if "7" in text else ["27"],
                review_status=Question.ReviewStatus.PENDING,
                created_by=self.teachers["math"],
            )
        return banks

    def _make_exam(self, *, title, description, atype, status, teacher, questions,
                   grade_name=None, group_name=None, starts=None, ends=None,
                   duration=30, max_attempts=1, published_days_ago=None):
        exam = Assessment.objects.create(
            tenant=self.tenant, title=title, description=description,
            assessment_type=atype, status=status, duration_minutes=duration,
            max_attempts=max_attempts, passing_score=Decimal("50.00"),
            starts_at=starts, ends_at=ends,
            published_at=(self.now - timedelta(days=published_days_ago))
            if published_days_ago is not None else None,
            created_by=teacher,
        )
        for i, q in enumerate(questions, start=1):
            AssessmentQuestion.objects.create(
                tenant=self.tenant, assessment=exam, question=q, order=i
            )
        if grade_name:
            AssessmentTarget.objects.create(
                tenant=self.tenant, assessment=exam,
                target_type=AssessmentTarget.TargetType.GRADE,
                grade=self.grades[grade_name],
            )
        if group_name:
            AssessmentTarget.objects.create(
                tenant=self.tenant, assessment=exam,
                target_type=AssessmentTarget.TargetType.GROUP,
                group=self.groups[group_name],
            )
        return exam

    def _make_attempt(self, exam, questions, student, si, *, status, days_ago,
                      duration_minutes=30, grade_essay=True):
        """One attempt with answers; score follows a per-student ability
        pattern so class results look like a real distribution."""
        started = self.now - timedelta(days=days_ago, minutes=si * 3)
        if status == ExamAttempt.Status.IN_PROGRESS:
            started = self.now - timedelta(minutes=10)
        max_score = sum(q.points for q in questions)
        attempt = ExamAttempt.objects.create(
            tenant=self.tenant, assessment=exam, student=student, attempt_number=1,
            status=status, question_order=[str(q.id) for q in questions],
            option_order={}, max_score=max_score, expires_at=None,
        )
        ExamAttempt.objects.filter(pk=attempt.pk).update(
            started_at=started,
            expires_at=started + timedelta(minutes=duration_minutes)
            if duration_minutes else None,
        )
        if status == ExamAttempt.Status.IN_PROGRESS:
            return attempt
        ability = 4 + (si * 7) % 7  # 4..10 of 10 questions correct-ish
        score = Decimal("0")
        essay_pending = False
        for qi, q in enumerate(questions):
            correct = (si * 7 + qi * 3) % 10 < ability
            if q.question_type == Question.QuestionType.ESSAY:
                if grade_essay:
                    awarded = q.points if correct else q.points / 2
                    score += awarded
                    AttemptAnswer.objects.create(
                        tenant=self.tenant, attempt=attempt, question=q,
                        text_answer="إجابة مقالية منظمة بخطوات واضحة ومثال تطبيقي.",
                        is_correct=bool(correct), awarded_points=awarded,
                        graded_at=started + timedelta(days=1),
                        graded_by=exam.created_by,
                    )
                else:
                    essay_pending = True
                    AttemptAnswer.objects.create(
                        tenant=self.tenant, attempt=attempt, question=q,
                        text_answer="إجابة مقالية بانتظار تصحيح المعلم.",
                    )
            elif q.question_type == Question.QuestionType.SHORT_ANSWER:
                awarded = q.points if correct else Decimal("0")
                score += awarded
                AttemptAnswer.objects.create(
                    tenant=self.tenant, attempt=attempt, question=q,
                    text_answer=q.accepted_answers[0] if correct else "إجابة غير صحيحة",
                    is_correct=correct, awarded_points=awarded,
                )
            else:
                options = list(q.options.all())
                chosen = next(o for o in options if o.is_correct == correct) \
                    if correct else next(o for o in options if not o.is_correct)
                awarded = q.points if correct else Decimal("0")
                score += awarded
                AttemptAnswer.objects.create(
                    tenant=self.tenant, attempt=attempt, question=q,
                    chosen_option=chosen, is_correct=correct, awarded_points=awarded,
                )
        final_status = ExamAttempt.Status.SUBMITTED if essay_pending else status
        ExamAttempt.objects.filter(pk=attempt.pk).update(
            status=final_status, score=score,
            is_passed=(score / max_score * 100 >= 50) if not essay_pending else None,
            submitted_at=started + timedelta(minutes=22),
            graded_at=None if essay_pending else started + timedelta(days=1),
        )
        attempt.refresh_from_db()
        return attempt

    def _build_exams(self, banks):
        now = self.now
        math_qs = banks["math"][1]
        physics_qs = [banks["physics"][1][i] for i in (0, 1, 3, 5, 7)]
        arabic_qs = banks["arabic"][1][:6]
        english_qs = banks["english"][1][:5]
        sec1 = self.group_students["1ث-أ"] + self.group_students["1ث-ب"]
        prep1 = self.group_students["1ع-أ"] + self.group_students["1ع-ب"]

        # 1) Graded monthly exam — full الأول الثانوي cohort, results in.
        monthly = self._make_exam(
            title="امتحان الرياضيات الشهري — الأول الثانوي",
            description="امتحان شهري على وحدة الجبر والدوّال. المدة 45 دقيقة.",
            atype=Assessment.AssessmentType.MONTHLY_EXAM,
            status=Assessment.Status.CLOSED, teacher=self.teachers["math"],
            questions=math_qs, grade_name="الأول الثانوي",
            starts=now - timedelta(days=9), ends=now - timedelta(days=7),
            duration=45, max_attempts=1, published_days_ago=12,
        )
        for si, student in enumerate(sec1):
            self._make_attempt(monthly, math_qs, student, si,
                               status=ExamAttempt.Status.GRADED, days_ago=8,
                               duration_minutes=45)

        # 2) Open now — physics quiz, mixed attempt states.
        physics = self._make_exam(
            title="اختبار الفيزياء القصير — الحركة وقوانين نيوتن",
            description="اختبار قصير مفتوح الآن لطلاب الأول الثانوي. المدة 30 دقيقة.",
            atype=Assessment.AssessmentType.QUIZ,
            status=Assessment.Status.PUBLISHED, teacher=self.teachers["physics"],
            questions=physics_qs, grade_name="الأول الثانوي",
            starts=now - timedelta(days=1), ends=now + timedelta(days=3),
            duration=30, max_attempts=2, published_days_ago=1,
        )
        for si, student in enumerate(sec1[:4]):
            self._make_attempt(physics, physics_qs, student, si + 2,
                               status=ExamAttempt.Status.GRADED, days_ago=0)
        for si, student in enumerate(sec1[4:6]):
            # Essay awaiting manual grading -> SUBMITTED.
            self._make_attempt(physics, physics_qs, student, si + 5,
                               status=ExamAttempt.Status.SUBMITTED, days_ago=0,
                               grade_essay=False)
        self._make_attempt(physics, physics_qs, sec1[6], 6,
                           status=ExamAttempt.Status.IN_PROGRESS, days_ago=0)
        # Hero student (sec1[0]) already graded above; sec1[7:] not started.

        # 3) Upcoming — Arabic exam next days.
        self._make_exam(
            title="امتحان اللغة العربية — النحو والبلاغة",
            description="امتحان قادم على الجملة الاسمية والمفعول المطلق والتشبيه.",
            atype=Assessment.AssessmentType.MONTHLY_EXAM,
            status=Assessment.Status.PUBLISHED, teacher=self.teachers["arabic"],
            questions=arabic_qs, grade_name="الأول الثانوي",
            starts=now + timedelta(days=2), ends=now + timedelta(days=5),
            duration=40, max_attempts=1, published_days_ago=0,
        )

        # 4) Open practice — English, الأول الإعدادي, retakes allowed.
        practice = self._make_exam(
            title="تدريب اللغة الإنجليزية — Unit 1",
            description="تدريب مفتوح بدون حد زمني، يمكن إعادة المحاولة.",
            atype=Assessment.AssessmentType.PRACTICE,
            status=Assessment.Status.PUBLISHED, teacher=self.teachers["english"],
            questions=english_qs, grade_name="الأول الإعدادي",
            starts=now - timedelta(days=3), ends=now + timedelta(days=14),
            duration=None, max_attempts=5, published_days_ago=3,
        )
        for si, student in enumerate(prep1[:8]):
            self._make_attempt(practice, english_qs, student, si + 1,
                               status=ExamAttempt.Status.GRADED, days_ago=2,
                               duration_minutes=None)

        # 5) Draft — teacher still building it.
        self._make_exam(
            title="اختبار الرياضيات — الهندسة التحليلية (مسودة)",
            description="مسودة قيد الإعداد لاختبار الهندسة التحليلية.",
            atype=Assessment.AssessmentType.QUIZ,
            status=Assessment.Status.DRAFT, teacher=self.teachers["math"],
            questions=math_qs[:4], duration=25, max_attempts=1,
        )

    def _build_fees(self):
        t, today = self.tenant, self.today
        for i, student in enumerate(self.students):
            # First installment — due in the past: paid / partial / overdue.
            charge = FeeCharge.objects.create(
                tenant=t, student=student, title="القسط الأول — مصروفات دراسية",
                amount=Decimal("4500.00"), due_date=today - timedelta(days=30),
                note="قسط الفصل الدراسي الأول.",
            )
            bucket = i % 10
            if bucket < 7:
                FeePayment.objects.create(
                    tenant=t, charge=charge, amount=Decimal("4500.00"),
                    paid_on=today - timedelta(days=25 - (i % 10)),
                    method=FeePayment.Method.BANK if i % 2 else FeePayment.Method.CASH,
                    reference=f"NOOR-{7000 + i}", recorded_by=self.admin,
                )
            elif bucket < 9:
                FeePayment.objects.create(
                    tenant=t, charge=charge, amount=Decimal("2000.00"),
                    paid_on=today - timedelta(days=12),
                    method=FeePayment.Method.CASH, reference=f"NOOR-{7000 + i}",
                    recorded_by=self.admin,
                )
            # bucket 9: unpaid and overdue.
            # Second installment — upcoming.
            FeeCharge.objects.create(
                tenant=t, student=student, title="القسط الثاني — مصروفات دراسية",
                amount=Decimal("4500.00"), due_date=today + timedelta(days=45),
                note="قسط الفصل الدراسي الثاني.",
            )
            # Activities fee for half the school, due soon, some paid.
            if i % 2 == 0:
                activity = FeeCharge.objects.create(
                    tenant=t, student=student, title="مصروفات الأنشطة والرحلات",
                    amount=Decimal("600.00"), due_date=today + timedelta(days=10),
                )
                if i % 4 == 0:
                    FeePayment.objects.create(
                        tenant=t, charge=activity, amount=Decimal("600.00"),
                        paid_on=today - timedelta(days=3),
                        method=FeePayment.Method.BANK, reference=f"ACT-{3000 + i}",
                        recorded_by=self.admin,
                    )
                elif i % 4 == 2:
                    # Partial payment before the due date -> PARTIAL.
                    FeePayment.objects.create(
                        tenant=t, charge=activity, amount=Decimal("250.00"),
                        paid_on=today - timedelta(days=2),
                        method=FeePayment.Method.CASH, reference=f"ACT-{3000 + i}",
                        recorded_by=self.admin,
                    )

    def _announce(self, sender, title, body, audience, recipients, group=None,
                  days_ago=1, read_ratio=0.6):
        from apps.messaging.views_announcements import audience_allows_role

        recipients = list(
            {
                u.id: u
                for u in recipients
                if u.id != sender.id and audience_allows_role(audience, u.role)
            }.values()
        )
        announcement = Announcement.objects.create(
            tenant=self.tenant, sender=sender, title=title, body=body,
            audience=audience, group=group, recipient_count=len(recipients),
        )
        Announcement.objects.filter(pk=announcement.pk).update(
            created_at=self.now - timedelta(days=days_ago)
        )
        for i, user in enumerate(recipients):
            AnnouncementRecipient.objects.create(
                tenant=self.tenant, announcement=announcement, user=user,
                read_at=self.now - timedelta(days=days_ago, hours=-2)
                if i < len(recipients) * read_ratio else None,
            )
        return announcement

    def _build_announcements_and_messages(self):
        t = self.tenant
        self._meeting_announcement = self._announce(
            self.owner, "اجتماع أولياء الأمور الشهري",
            "يسرّ إدارة مدارس النور الأهلية دعوتكم لحضور الاجتماع الشهري "
            "لأولياء الأمور يوم الخميس القادم الساعة الخامسة مساءً في قاعة "
            "المدرسة الرئيسية، لمناقشة نتائج اختبارات الشهر وخطة الأنشطة.",
            Announcement.Audience.PARENTS, self.parents, days_ago=2,
        )
        self._announce(
            self.owner, "يوم النشاط الرياضي",
            "يقام يوم النشاط الرياضي يوم الأربعاء القادم في فناء المدرسة، "
            "والحضور بالزي الرياضي لجميع الطلاب والمعلمين وأولياء الأمور.",
            Announcement.Audience.SCHOOL,
            [self.admin, *self.teachers.values(), *self.students, *self.parents],
            days_ago=1,
        )
        self._announce(
            self.admin, "تذكير: موعد القسط الثاني",
            "نذكّر أولياء الأمور الكرام بأن آخر موعد لسداد القسط الثاني "
            "بعد 45 يومًا. يمكن السداد نقدًا لدى الإدارة أو بتحويل بنكي.",
            Announcement.Audience.PARENTS, self.parents, days_ago=1,
        )
        self._announce(
            self.owner, "ورشة تطوير مهني للمعلمين",
            "ورشة تدريبية حول تصميم الاختبارات الإلكترونية يوم السبت "
            "القادم من 10 صباحًا حتى 1 ظهرًا في معمل الحاسب.",
            Announcement.Audience.TEACHERS, list(self.teachers.values()), days_ago=3,
        )
        hero_group_students = self.group_students["1ث-أ"]
        self._announce(
            self.teachers["physics"], "اختبار الفيزياء القصير مفتوح الآن",
            "اختبار الفيزياء القصير (الحركة وقوانين نيوتن) مفتوح الآن "
            "ويُغلق بعد ثلاثة أيام. بالتوفيق يا أبطال الأول الثانوي.",
            Announcement.Audience.GROUP, hero_group_students,
            group=self.groups["1ث-أ"], days_ago=1,
        )
        hero_parents = list({self.parents[self.students.index(st) // 2].id: self.parents[self.students.index(st) // 2] for st in hero_group_students}.values())
        self._announce(
            self.teachers["math"], "نتائج امتحان الرياضيات الشهري",
            "تم نشر نتائج امتحان الرياضيات الشهري لطلاب الأول الثانوي. "
            "يمكنكم متابعة الدرجات من حساب ولي الأمر.",
            Announcement.Audience.GROUP_PARENTS, hero_parents,
            group=self.groups["1ث-أ"], days_ago=4,
        )
        # Parent <-> teacher threads.
        threads = [
            (self.teachers["math"], self.parents[0], self.students[0], [
                (self.parents[0], "السلام عليكم أستاذ محمد، كيف مستوى يوسف في الرياضيات هذا الشهر؟"),
                (self.teachers["math"], "وعليكم السلام، يوسف ممتاز ما شاء الله، درجته في الامتحان الشهري من الأعلى في الفصل."),
                (self.parents[0], "الحمد لله، شكرًا لمتابعتكم. هل تنصحون بتدريبات إضافية في الهندسة؟"),
                (self.teachers["math"], "نعم، رفعت تدريبات إضافية على المنصة في قسم المحتوى، وأنصحه بحلّها قبل اختبار الهندسة."),
            ]),
            (self.teachers["physics"], self.parents[2], self.students[5], [
                (self.teachers["physics"], "السلام عليكم، نلاحظ غيابًا متكررًا عن حصص الفيزياء، هل كل شيء بخير؟"),
                (self.parents[2], "وعليكم السلام، كان مريضًا الأسبوع الماضي وقدّمنا عذرًا طبيًا للإدارة."),
                (self.teachers["physics"], "سلامته ألف سلامة. الاختبار القصير مفتوح لثلاثة أيام، ويمكنه مراجعة ملخص قوانين نيوتن على المنصة."),
            ]),
            (self.teachers["arabic"], self.parents[1], self.students[2], [
                (self.parents[1], "مساء الخير أستاذ خالد، هل توجد قراءات مقترحة لتقوية اللغة العربية؟"),
                (self.teachers["arabic"], "مساء النور، أنصح بقصص قصيرة من مكتبة المدرسة، وسأرسل قائمة مقترحة هذا الأسبوع."),
            ]),
            (self.teachers["english"], self.parents[6], self.students[12], [
                (self.teachers["english"], "Hello! Your child did very well in the Unit 1 practice quiz."),
                (self.parents[6], "Thank you so much, we will keep practicing at home."),
            ]),
        ]
        for ti, (teacher, parent, student, messages) in enumerate(threads):
            thread = Thread.objects.create(
                tenant=t, teacher=teacher, parent=parent, student=student
            )
            last_at = None
            for mi, (sender, body) in enumerate(messages):
                msg = Message.objects.create(
                    tenant=t, thread=thread, sender=sender, body=body,
                    read_at=self.now - timedelta(days=1) if mi < len(messages) - 1 else None,
                )
                last_at = self.now - timedelta(days=2 - ti, hours=mi)
                Message.objects.filter(pk=msg.pk).update(created_at=last_at)
            Thread.objects.filter(pk=thread.pk).update(last_message_at=last_at)


    def _build_homework(self):
        t = self.tenant
        group = self.groups["1ث-أ"]
        students = self.group_students["1ث-أ"]
        specs = [
            ("واجب الرياضيات: حل معادلات الدرجة الثانية", "حل الأسئلة ١ إلى ٥ في صفحة ٤٢ مع خطوات الحل.", "math", 2, 10),
            ("واجب الفيزياء: قوانين نيوتن", "لخّص قوانين نيوتن الثلاثة مع مثال من الحياة لكل قانون.", "physics", 4, 10),
            ("واجب اللغة العربية: إعراب وتعبير", "أعرب الجملتين في الكتاب واكتب فقرة عن أهمية القراءة.", "arabic", 6, 20),
        ]
        for title, desc, key, days, score in specs:
            hw = Homework.objects.create(
                tenant=t, group=group, title=title, description=desc,
                due_at=self.now + timedelta(days=days), max_score=Decimal(score),
                status=Homework.Status.PUBLISHED, created_by=self.teachers[key],
            )
            for i, student in enumerate(students[:4]):
                HomeworkSubmission.objects.create(
                    tenant=t, homework=hw, student=student,
                    text="إجابة الطالب التجريبية مع خطوات الحل والشرح.",
                    status=HomeworkSubmission.Status.GRADED if i < 2 else HomeworkSubmission.Status.SUBMITTED,
                    score=Decimal(score - i) if i < 2 else None,
                    feedback="عمل جيد، واصل بهذا المستوى." if i < 2 else "",
                    graded_by=self.teachers[key] if i < 2 else None,
                    graded_at=self.now if i < 2 else None,
                )

    def _build_notifications(self):
        t = self.tenant
        items = [
            (self.students[0], Notification.Type.EXAM_GRADED, "نتيجة جديدة",
             "تم تصحيح امتحان الرياضيات الشهري — درجتك متاحة الآن."),
            (self.students[0], Notification.Type.EXAM_PUBLISHED, "امتحان جديد",
             "اختبار الفيزياء القصير مفتوح الآن ويُغلق بعد ثلاثة أيام."),
            (self.parents[0], Notification.Type.EXAM_GRADED, "نتيجة يوسف",
             "نُشرت نتيجة يوسف في امتحان الرياضيات الشهري."),
            (self.parents[0], Notification.Type.ANNOUNCEMENT, "إعلان جديد",
             "اجتماع أولياء الأمور الشهري يوم الخميس القادم.",
             f"/messages?announcement={self._meeting_announcement.id}"),
            (self.teachers["physics"], Notification.Type.EXAM_SUBMITTED, "محاولات بانتظار التصحيح",
             "توجد إجابات مقالية بانتظار تصحيحك في اختبار الفيزياء القصير."),
            (self.teachers["math"], Notification.Type.QUESTION_PENDING, "أسئلة بانتظار المراجعة",
             "أضفت سؤالين جديدين لبنك الرياضيات بانتظار اعتماد الإدارة."),
            (self.owner, Notification.Type.QUESTION_PENDING, "مراجعة أسئلة",
             "يوجد سؤالان بانتظار الاعتماد في بنك أسئلة الرياضيات."),
            (self.admin, Notification.Type.SYSTEM, "متابعة المصروفات",
             "توجد أقساط أولى متأخرة تحتاج متابعة مع أولياء الأمور."),
        ]
        links = {
            Notification.Type.EXAM_GRADED: "/assessments",
            Notification.Type.EXAM_PUBLISHED: "/assessments",
            Notification.Type.ANNOUNCEMENT: "/messages",
            Notification.Type.EXAM_SUBMITTED: "/assessments",
            Notification.Type.QUESTION_PENDING: "/questions",
            Notification.Type.SYSTEM: "/fees",
        }
        for item in items:
            user, ntype, title, message = item[:4]
            link = item[4] if len(item) > 4 else links.get(ntype, "/notifications")
            Notification.objects.create(
                user=user, tenant=t, type=ntype, title=title, message=message,
                link=link,
            )

    # ------------------------------------------------------------------
    def _print_summary(self, tenant, credentials=None):
        counts = {
            "users": User.objects.filter(tenant=tenant).count(),
            "teachers": User.objects.filter(tenant=tenant, role="TEACHER").count(),
            "students": User.objects.filter(tenant=tenant, role="STUDENT").count(),
            "parents": User.objects.filter(tenant=tenant, role="PARENT").count(),
            "groups": Group.objects.filter(tenant=tenant).count(),
            "courses": Course.objects.filter(tenant=tenant).count(),
            "timetable_slots": TimetableSlot.objects.filter(tenant=tenant).count(),
            "attendance_sessions": AttendanceSession.objects.filter(tenant=tenant).count(),
            "attendance_records": AttendanceRecord.objects.filter(tenant=tenant).count(),
            "question_banks": QuestionBank.objects.filter(tenant=tenant).count(),
            "questions_approved": Question.objects.filter(
                tenant=tenant, review_status="APPROVED").count(),
            "exams": Assessment.objects.filter(tenant=tenant).count(),
            "attempts": ExamAttempt.objects.filter(tenant=tenant).count(),
            "fee_charges": FeeCharge.objects.filter(tenant=tenant).count(),
            "fee_payments": FeePayment.objects.filter(tenant=tenant).count(),
            "announcements": Announcement.objects.filter(tenant=tenant).count(),
            "message_threads": Thread.objects.filter(tenant=tenant).count(),
            "content_items": Content.objects.filter(tenant=tenant).count(),
        }
        self.stdout.write(self.style.SUCCESS(f"✅ {tenant.name} (slug={tenant.slug})"))
        self.stdout.write("Counts: " + ", ".join(f"{k}={v}" for k, v in counts.items()))
        if credentials is not None and credentials.issued_any:
            self.stdout.write(
                "Hero logins: "
                f"owner={OWNER_EMAIL}, admin={ADMIN_PHONE}, "
                f"teacher={HERO_TEACHER_PHONE}, student={HERO_STUDENT_CODE}, "
                f"parent={HERO_PARENT_PHONE} (passwords below, once)."
            )
            credentials.print_once(self.stdout)
        else:
            self.stdout.write(
                "No credentials printed: existing passwords are unchanged "
                "and not recoverable. Use --rotate-passwords to issue "
                "fresh ones."
            )
