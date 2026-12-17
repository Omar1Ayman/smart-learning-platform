import { apiClient } from "@/lib/api/client";
import type { AdminDashboard, StudentDashboard, TeacherDashboard } from "@/types";

/**
 * Wave D0c-3a — dashboard endpoints accept `days` (7/14/30/90).
 * Backend normalizes invalid values to the per-view default.
 */
export type DashboardRange = 7 | 14 | 30 | 90;

export async function getAdminDashboard(days: DashboardRange = 7) {
  const { data } = await apiClient.get<AdminDashboard>("/dashboard/admin/", {
    params: { days },
  });
  return data;
}

export async function getTeacherDashboard(days: DashboardRange = 30) {
  const { data } = await apiClient.get<TeacherDashboard>("/dashboard/teacher/", {
    params: { days },
  });
  return data;
}

export async function getStudentDashboard(days: DashboardRange = 30) {
  const { data } = await apiClient.get<StudentDashboard>("/dashboard/student/", {
    params: { days },
  });
  return data;
}
import type { AdminReports } from "@/types";

/**
 * Batch 18: tenant-wide operational reports (OWNER/ADMIN only).
 * Returns aggregated attendance, exam, and teacher-activity data
 * over the given range.
 */
export async function getAdminReports(days: DashboardRange = 7) {
  const { data } = await apiClient.get<AdminReports>("/dashboard/reports/", {
    params: { days },
  });
  return data;
}
export interface WeakArea {
  bank_id: string;
  bank_name: string;
  subject_name: string | null;
  answered: number;
  correct: number;
  accuracy: number;
  weak: boolean;
}

export interface WeakAreasResponse {
  days: number;
  areas: WeakArea[];
  weak_count: number;
  most_missed: { question_id: string; text: string; misses: number }[];
}

export async function getStudentWeakAreas(days: DashboardRange = 90) {
  const { data } = await apiClient.get<WeakAreasResponse>("/dashboard/student/weak-areas/", {
    params: { days },
  });
  return data;
}

export interface AtRiskStudent {
  student_id: string;
  name: string;
  group_name: string | null;
  score: number;
  level: "HIGH" | "MEDIUM";
  avg_percentage: number | null;
  reasons: string[];
}

export interface AtRiskResponse {
  days: number;
  total_students: number;
  high_count?: number;
  medium_count?: number;
  students: AtRiskStudent[];
}

export async function getAtRiskStudents(days: DashboardRange = 30) {
  const { data } = await apiClient.get<AtRiskResponse>("/dashboard/at-risk/", {
    params: { days },
  });
  return data;
}

export interface ParentDraft {
  sent: false;
  subject: string;
  body: string;
  recipients: { name: string; email: string | null; phone?: string; relationship: string }[];
}

export async function getParentDraft(studentId: string) {
  const { data } = await apiClient.get<ParentDraft>(
    `/dashboard/at-risk/${studentId}/parent-draft/`
  );
  return data;
}

export interface StudentTimeline {
  weeks: {
    week_start: string;
    attendance_pct: number | null;
    sessions: number;
    exam_avg: number | null;
    exams: number;
  }[];
  events: { date: string; kind: "ABSENT" | "LATE" | "EXAM" | string; label: string }[];
}

export async function getStudentTimeline(studentId: string) {
  const { data } = await apiClient.get<StudentTimeline>(
    `/dashboard/students/${studentId}/timeline/`
  );
  return data;
}

export async function downloadPrincipalReport(days: DashboardRange, format: "xlsx" | "pdf" = "xlsx") {
  const response = await apiClient.get(
    format === "pdf" ? "/dashboard/reports/export-pdf/" : "/dashboard/reports/export/",
    { params: { days }, responseType: "blob" }
  );
  const url = URL.createObjectURL(response.data);
  const a = document.createElement("a");
  a.href = url;
  a.download = `school-report-${days}d.${format}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function downloadAttendanceReport(days: DashboardRange) {
  const response = await apiClient.get("/dashboard/attendance-report/", {
    params: { days, export: "xlsx" },
    responseType: "blob",
  });
  const url = URL.createObjectURL(response.data);
  const a = document.createElement("a");
  a.href = url;
  a.download = `attendance-${days}d.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface SchoolHealth {
  days: number;
  score: number | null;
  label: string;
  attendance_rate: number | null;
  exam_avg: number | null;
  students_total: number;
  students_flagged: number;
  flagged_pct: number | null;
  pending_grading: number;
  inactive_teachers: number;
  notes: string[];
}

export async function getSchoolHealth(days: DashboardRange = 30) {
  const { data } = await apiClient.get<SchoolHealth>("/dashboard/school-health/", {
    params: { days },
  });
  return data;
}

export interface ParentGaps {
  students_without_parent_count: number;
  students_without_parent: { student_id: string; name: string; group_name: string | null }[];
  parents_without_child: { parent_id: string; name: string; email: string | null; phone?: string }[];
}

export async function getParentGaps() {
  const { data } = await apiClient.get<ParentGaps>("/dashboard/parent-gaps/");
  return data;
}

export interface ClassPulse {
  days: number;
  groups: {
    group_id: string;
    group_name: string;
    students: number;
    attendance_pct: number | null;
    exam_avg: number | null;
    flagged: number;
  }[];
}

export async function getClassPulse() {
  const { data } = await apiClient.get<ClassPulse>("/dashboard/teacher/class-pulse/");
  return data;
}

export interface AttendanceAnomaly {
  type: "streak" | "weekday" | "drop" | "mass_absence";
  severity: "HIGH" | "MEDIUM";
  student_id?: string;
  student: string | null;
  group: string;
  detail: string;
}
export async function getAttendanceAnomalies() {
  const { data } = await apiClient.get<{ days: number; count: number; items: AttendanceAnomaly[] }>(
    "/dashboard/attendance-anomalies/"
  );
  return data;
}

export interface ProgressSummary {
  student: string;
  text: string;
  attendance_now: number | null;
  exam_now: number | null;
  draft: boolean;
}
export async function getProgressSummary(studentId: string) {
  const { data } = await apiClient.get<ProgressSummary>(
    `/dashboard/students/${studentId}/progress-summary/`
  );
  return data;
}

export interface AttendanceReportRow {
  student_id: string;
  student: string;
  group: string;
  present: number;
  late: number;
  absent: number;
  excused: number;
  sessions: number;
  rate: number | null;
}
export interface AttendanceReportPage {
  days: number;
  total: number;
  page: number;
  students: AttendanceReportRow[];
  average_rate: number | null;
}
export async function getAttendanceReport(days: number, page: number, pageSize = 50) {
  const { data } = await apiClient.get<AttendanceReportPage>("/dashboard/attendance-report/", {
    params: { days, page, page_size: pageSize },
  });
  return data;
}
