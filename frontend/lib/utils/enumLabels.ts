/**
 * Arabic labels for backend enum values.
 *
 * UI must never render a raw backend enum (DRAFT, MCQ, TEACHER, …).
 * Every helper falls back to a neutral Arabic label instead of echoing
 * the unknown value, so a new backend value degrades gracefully.
 */

const ASSESSMENT_TYPE: Record<string, string> = {
  QUIZ: "اختبار قصير",
  PRACTICE: "تدريب",
  MONTHLY_EXAM: "امتحان شهري",
  MIDTERM: "منتصف الترم",
  HALF_YEAR_EXAM: "نصف العام",
  FINAL: "امتحان نهائي",
  END_OF_TERM: "نهاية الترم",
  END_OF_YEAR: "نهاية العام",
  MOCK_EXAM: "امتحان تجريبي",
  ASSIGNMENT: "واجب",
};

const QUESTION_TYPE: Record<string, string> = {
  MCQ: "اختيار من متعدد",
  TRUE_FALSE: "صح / خطأ",
  SHORT_ANSWER: "إجابة قصيرة",
  ESSAY: "مقالي",
};

const ROLE: Record<string, string> = {
  OWNER: "مالك المؤسسة",
  ADMIN: "مسؤول",
  TEACHER: "معلّم",
  STUDENT: "طالب",
  PARENT: "ولي أمر",
};

const STATUS: Record<string, string> = {
  // Assessments / attempts
  DRAFT: "مسودة",
  PENDING_REVIEW: "بانتظار المراجعة",
  PUBLISHED: "منشور",
  CLOSED: "مغلق",
  ARCHIVED: "مؤرشف",
  IN_PROGRESS: "قيد التنفيذ",
  SUBMITTED: "بانتظار التصحيح",
  GRADED: "مصححة",
  NOT_STARTED: "لم يبدأ",
  EXPIRED: "منتهية",
  VOIDED: "ملغاة",
  // Enrollments / years / generic lifecycle
  ACTIVE: "نشط",
  INACTIVE: "غير نشط",
  COMPLETED: "مكتمل",
  CLOSING: "قيد الإغلاق",
  // Attendance
  SCHEDULED: "مجدولة",
  OPEN: "مفتوحة",
  CANCELLED: "ملغاة",
  PRESENT: "حاضر",
  LATE: "متأخر",
  ABSENT: "غائب",
  EXCUSED: "بعذر",
  // Review / admissions
  PENDING: "قيد المراجعة",
  APPROVED: "معتمد",
  REJECTED: "مرفوض",
  NEW: "جديد",
  UNDER_REVIEW: "قيد المراجعة",
  NEEDS_INFO: "يحتاج استكمالًا",
  ACCEPTED: "مقبول",
  WAITLIST: "قائمة انتظار",
  // Difficulty
  EASY: "سهل",
  MEDIUM: "متوسط",
  HARD: "صعب",
  // Content
  VIDEO: "فيديو",
  PDF: "ملف PDF",
  IMAGE: "صورة",
  LINK: "رابط",
  TEXT: "نص",
  AUDIO: "صوت",
  FILE: "ملف",
  DOCUMENT: "مستند",
  BOOK: "كتاب",
  EXTERNAL_LINK: "رابط",
  SUMMARY: "ملخص",
  LESSON_EXPLANATION: "شرح درس",
  CHAPTER_RESOURCE: "مرفق فصل",
  // Billing cycle / misc
  MONTHLY: "شهري",
  YEARLY: "سنوي",
  MALE: "ذكر",
  FEMALE: "أنثى",
  FATHER: "الأب",
  MOTHER: "الأم",
  GUARDIAN: "ولي أمر / وصي",
};

function lookup(map: Record<string, string>, value: string | null | undefined, fallback: string): string {
  if (!value) return fallback;
  return map[value] ?? fallback;
}

export const assessmentTypeLabel = (v: string | null | undefined) =>
  lookup(ASSESSMENT_TYPE, v, "امتحان");
export const questionTypeLabel = (v: string | null | undefined) =>
  lookup(QUESTION_TYPE, v, "سؤال");
export const roleLabel = (v: string | null | undefined) =>
  lookup(ROLE, v, "مستخدم");
export const statusLabelAr = (v: string | null | undefined) =>
  lookup(STATUS, v, "حالة غير معروفة");
export const enumLabelAr = (v: string | null | undefined) =>
  lookup({ ...STATUS, ...ROLE, ...QUESTION_TYPE, ...ASSESSMENT_TYPE }, v, "غير محدد");

/** Distinct filter options for assessment types (no duplicate labels). */
export const ASSESSMENT_TYPE_OPTIONS = Object.entries(ASSESSMENT_TYPE).map(
  ([value, label]) => ({ value, label }),
);
