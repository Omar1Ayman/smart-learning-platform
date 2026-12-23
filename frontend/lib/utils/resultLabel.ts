export interface AttemptResultLike {
  status?: string | null;
  percentage?: number | string | null;
  is_passed?: boolean | null;
  passed?: boolean | null;
  score?: number | string | null;
  max_score?: number | string | null;
  passing_score?: number | string | null;
}

export type AttemptResultKind =
  | "passed" | "failed" | "ungraded" | "in_progress" | "expired" | "voided";

export interface DerivedAttemptResult {
  kind: AttemptResultKind;
  /** «ناجح» / «راسب» / «غير مصححة» / … */
  label: string;
  percentage: number | null;
}

/** Single derivation for result labels (parent + teacher): «غير مصححة»
 *  ONLY for a truly ungraded SUBMITTED attempt; a GRADED attempt always
 *  shows ناجح/راسب (passed flag if present, else percentage vs the
 *  passing score, percentage computed from score/max when missing). */
export function deriveAttemptResult(a: AttemptResultLike): DerivedAttemptResult {
  let pct =
    a.percentage === null || a.percentage === undefined
      ? null
      : Number(a.percentage);
  if (pct === null || !Number.isFinite(pct)) {
    const score = Number(a.score);
    const max = Number(a.max_score);
    pct = Number.isFinite(score) && max > 0 ? (score / max) * 100 : null;
  }
  switch (a.status) {
    case "SUBMITTED":
      return { kind: "ungraded", label: "غير مصححة", percentage: pct };
    case "IN_PROGRESS":
      return { kind: "in_progress", label: "قيد التنفيذ", percentage: pct };
    case "EXPIRED":
      return { kind: "expired", label: "انتهت المحاولة", percentage: pct };
    case "VOIDED":
      return { kind: "voided", label: "ملغاة", percentage: pct };
    case "GRADED":
    default: {
      const flag = a.is_passed ?? a.passed;
      if (flag === true) return { kind: "passed", label: "ناجح", percentage: pct };
      if (flag === false) return { kind: "failed", label: "راسب", percentage: pct };
      if (a.status === "GRADED" && pct !== null) {
        const threshold = Number(a.passing_score);
        const passAt = Number.isFinite(threshold) && threshold > 0 ? threshold : 50;
        return pct >= passAt
          ? { kind: "passed", label: "ناجح", percentage: pct }
          : { kind: "failed", label: "راسب", percentage: pct };
      }
      return { kind: "ungraded", label: "غير مصححة", percentage: pct };
    }
  }
}
