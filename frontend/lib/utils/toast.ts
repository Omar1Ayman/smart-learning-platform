import { toast } from "sonner";

interface ApiError {
  response?: {
    status?: number;
    data?: unknown;
  };
}

/** Arabic labels for common API field names, so a validation error reads
 *  «رقم الجوال: …» instead of leaking the raw field key. */
const FIELD_LABEL: Record<string, string> = {
  first_name: "الاسم الأول", last_name: "اسم العائلة", name: "الاسم",
  email: "البريد الإلكتروني", phone: "رقم الجوال", role: "الدور",
  parent_name: "اسم ولي الأمر", parent_email: "بريد ولي الأمر",
  parent_phone: "جوال ولي الأمر", title: "العنوان", body: "النص",
  description: "الوصف", group: "المجموعة", group_id: "المجموعة",
  student: "الطالب", student_id: "الطالب", teacher: "المعلم",
  course: "المقرر", grade: "الصف", stage: "المرحلة", subject: "المادة",
  amount: "المبلغ", due_date: "تاريخ الاستحقاق", due_at: "الموعد النهائي",
  max_score: "الدرجة الكاملة", score: "الدرجة", date: "التاريخ",
  start_time: "وقت البداية", end_time: "وقت النهاية",
  starts_at: "وقت البدء", ends_at: "وقت الانتهاء",
  duration_minutes: "المدة", max_attempts: "عدد المحاولات",
  passing_score: "درجة النجاح", assessment_type: "نوع الامتحان",
  audience: "الجمهور المستهدف", password: "كلمة المرور",
  username: "اسم المستخدم", code: "الكود", reason: "السبب",
  non_field_errors: "", detail: "", error: "", message: "",
};

const SKIP_KEYS = new Set([
  "status", "code", "blocked", "unmarked_count", "unmarked_students",
  "deleted", "archived", "guardian_deactivated", "recipient_count",
]);

function messagesFrom(value: unknown, field?: string): string[] {
  if (typeof value === "string") {
    if (!value.trim()) return [];
    const label = field ? FIELD_LABEL[field] : undefined;
    // Prefix the Arabic field label unless the backend message already
    // names the field (Arabic messages usually do / are self-contained).
    return [label && !/[\u0600-\u06FF]/.test(value) ? `${label}: ${value}` : value];
  }
  if (Array.isArray(value)) return value.flatMap((v) => messagesFrom(v, field));
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .filter(([k]) => !SKIP_KEYS.has(k))
      .flatMap(([k, v]) => messagesFrom(v, k));
  }
  return [];
}

/** Field -> first message, for inline form errors. Unwraps
 *  {error:{detail:{field:[...]}}}, {detail:{...}} and bare {field:[...]}. */
export function extractFieldErrors(err: unknown): Record<string, string> {
  const data = (err as ApiError)?.response?.data;
  const root =
    data && typeof data === "object"
      ? ((data as Record<string, unknown>).error as Record<string, unknown> | undefined)
          ?.detail ??
        (data as Record<string, unknown>).detail ??
        data
      : null;
  if (!root || typeof root !== "object" || Array.isArray(root)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(root as Record<string, unknown>)) {
    if (SKIP_KEYS.has(k) || k === "detail" || k === "message") continue;
    const msgs = messagesFrom(v);
    if (msgs.length) out[k] = msgs.join(" · ");
  }
  return out;
}

/**
 * Shared API error extraction — every backend shape surfaces in Arabic,
 * never a silent failure:
 *  {error:{detail:"…"}} · {error:{detail:{field:["…"]}}} · {detail:"…"}
 *  {field:["…"]} · {non_field_errors:["…"]} · {error:"…"} · {message:"…"}
 *  plain-string bodies, and our own `new Error("…")`.
 */
export function extractErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === "string" && err.trim()) return err;

  const data = (err as ApiError)?.response?.data;
  if (typeof data === "string" && data.trim() && !data.trim().startsWith("<")) {
    return data.trim();
  }
  if (data && typeof data === "object") {
    const d = data as Record<string, unknown>;
    const candidates: unknown[] = [
      (d.error as Record<string, unknown> | undefined)?.detail,
      typeof d.error === "string" ? d.error : undefined,
      d.detail,
      d.non_field_errors,
      d.message,
      // Bare field-error map (DRF default): everything except meta keys.
      Object.fromEntries(
        Object.entries(d).filter(([k]) => !SKIP_KEYS.has(k) && k !== "error")
      ),
    ];
    for (const c of candidates) {
      const msgs = [...new Set(messagesFrom(c))];
      if (msgs.length) return msgs.join(" · ");
    }
  }

  // Our own `new Error(...)` — message constructed by our code. AxiosError
  // is also an Error but its generic message must not mask the API detail
  // above; only use it when there was no API response at all.
  if (err instanceof Error && err.message.trim()) {
    const hasApiResponse = (err as unknown as { response?: unknown }).response;
    if (!hasApiResponse) return err.message;
    const status = (err as ApiError).response?.status;
    if (status === 403) return "ليست لديك صلاحية لتنفيذ هذا الإجراء.";
    if (status === 404) return "العنصر المطلوب غير موجود — ربما حُذف. حدّث الصفحة.";
    if (status && status >= 500) return "حدث خطأ في الخادم. حاول مرة أخرى بعد قليل.";
  }
  return fallback;
}

/** Returns a blocked-items list if the error came from bulk_delete. */
export function extractBlockedItems(
  err: unknown
): Array<{ id: string; label: string }> {
  const data = (err as ApiError)?.response?.data as
    | { error?: { blocked?: unknown } }
    | undefined;
  const blocked = data?.error?.blocked;
  return Array.isArray(blocked) ? blocked : [];
}

export function toastSuccess(message: string) {
  if (!message.trim()) return;
  const id = toast.success(message, { duration: 3000 });
  setTimeout(() => toast.dismiss(id), 3050);
}

export function toastError(err: unknown, fallback: string) {
  const message = extractErrorMessage(err, fallback);
  if (!message.trim()) return;
  const id = toast.error(message, { duration: 5000 });
  setTimeout(() => toast.dismiss(id), 5050);
}

export function toastWarning(message: string) {
  if (!message.trim()) return;
  const id = toast.warning(message, { duration: 6000 });
  setTimeout(() => toast.dismiss(id), 6050);
}

/**
 * Wave D0c fix — neutral info toast for mixed/partial outcomes.
 *
 * Bulk actions often produce a *summary* result, not a clean success or
 * a clean failure: "اعتُمد 3 · 1 من إنشائك". Calling toastError on that
 * paints the whole message red, which is misleading (3 actually
 * succeeded). This helper gives the message a neutral/amber skin.
 */
export function toastInfo(message: string) {
  if (!message.trim()) return;
  const id = toast.info(message, { duration: 5000 });
  setTimeout(() => toast.dismiss(id), 5050);
}

/**
 * Wave A3 — undo-friendly toast. Shows a message with a single action
 * button (e.g., "تراجع"). Auto-dismisses after `durationMs`.
 */
export function toastWithAction(
  message: string,
  options: {
    actionLabel: string;
    onAction: () => void;
    durationMs?: number;
  }
): string | number {
  const duration = options.durationMs ?? 5000;
  const id = toast.success(message, {
    duration,
    action: {
      label: options.actionLabel,
      onClick: options.onAction,
    },
  });
  return id;
}

/** Surface `_warnings` returned by the backend on a successful action. */
export function showResponseWarnings(response: unknown) {
  const warnings = (response as { _warnings?: Record<string, string[]> })
    ?._warnings;
  if (!warnings) return;
  for (const messages of Object.values(warnings)) {
    for (const msg of messages) {
      toastWarning(msg);
    }
  }
}