import { formatPercent } from "@/lib/utils/numbers";

export interface AttendanceCounts {
  /** Sessions attended (present+late) when the API provides it directly. */
  attended?: number | null;
  present?: number | null;
  late?: number | null;
  total?: number | null;
  /** Backend-computed rate, used only when counts are unavailable. */
  percentage?: number | null;
  rate?: number | null;
}

/** One attendance-rate derivation everywhere (dashboard/parent/student/
 *  my-attendance): attended/total from counts when provided, else the
 *  backend percentage. Returns null when there is nothing to rate. */
export function attendanceRate(c: AttendanceCounts): number | null {
  const attended =
    c.attended ??
    (c.present != null || c.late != null ? (c.present ?? 0) + (c.late ?? 0) : null);
  if (attended !== null && c.total && c.total > 0) {
    return (attended / c.total) * 100;
  }
  const provided = c.percentage ?? c.rate;
  return provided === null || provided === undefined || !Number.isFinite(Number(provided))
    ? null
    : Number(provided);
}

export function formatAttendanceRate(c: AttendanceCounts): string {
  const r = attendanceRate(c);
  return r === null ? "—" : formatPercent(r);
}
