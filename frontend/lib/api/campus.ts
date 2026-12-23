import { apiClient } from "@/lib/api/client";
import { extractErrorMessage } from "@/lib/utils/toast";

/** Arabic message from any DRF error shape — shared extractor. */
export function apiMessage(e: unknown, fallback: string): string {
  return extractErrorMessage(e, fallback);
}

export interface Slot {
  id: string;
  group: string;
  group_name: string;
  course: string;
  course_name: string;
  teacher: string;
  teacher_name: string;
  weekday: number;
  weekday_label: string;
  start_time: string;
  end_time: string;
  room: string;
}
export interface SlotInput {
  group: string;
  course: string;
  teacher: string;
  weekday: number;
  start_time: string;
  end_time: string;
  room: string;
}
export const listSlots = async (studentId?: string) =>
  (await apiClient.get<Slot[]>("/timetable/", { params: studentId ? { student: studentId } : {} })).data;
export const suggestSlots = async (group: string, teacher: string, room: string) =>
  (
    await apiClient.get<{ weekday: number; start_time: string; end_time: string }[]>(
      "/timetable/suggest/",
      { params: { group, teacher, room, minutes: 45 } }
    )
  ).data;
export const createSlot = async (i: SlotInput) => (await apiClient.post("/timetable/", i)).data;
export const deleteSlot = async (id: string) => apiClient.delete(`/timetable/${id}/`);

export interface ThreadRow {
  id: string;
  other: string;
  teacher?: string;
  parent?: string;
  student: string;
  last_message_at: string | null;
  unread: number;
}
export interface ThreadDetail extends ThreadRow {
  messages: { id: string; mine: boolean; body: string; at: string }[];
}
export interface Contact {
  user_id: string;
  name: string;
  student_id: string;
  student: string;
}
export const listContacts = async () =>
  (await apiClient.get<Contact[]>("/messaging/contacts/")).data;
export const listThreads = async () => (await apiClient.get<ThreadRow[]>("/messaging/threads/")).data;
export const getThread = async (id: string) =>
  (await apiClient.get<ThreadDetail>(`/messaging/threads/${id}/`)).data;
export const startThread = async (c: Contact, body: string) =>
  (
    await apiClient.post<{ thread_id: string }>("/messaging/threads/", {
      user_id: c.user_id,
      student_id: c.student_id,
      body,
    })
  ).data;
export const replyThread = async (id: string, body: string) =>
  (await apiClient.post(`/messaging/threads/${id}/`, { body })).data;

export interface FeeRow {
  id: string;
  student_id: string;
  student: string;
  title: string;
  amount: string;
  discount_amount?: string;
  discount_reason?: string;
  net_amount?: string;
  invoice_number?: string;
  paid: string;
  remaining: string;
  due_date: string;
  status: "PAID" | "PARTIAL" | "UNPAID" | "OVERDUE" | "CANCELLED";
  cancelled_at?: string | null;
  cancel_reason?: string;
  currency: string;
}
export interface FeeSummary {
  gross?: string;
  discounts?: string;
  billed: string;
  collected: string;
  outstanding: string;
  collection_rate: number | null;
  cancelled_count?: number;
  cancelled_amount?: string;
  by_status: Record<string, number>;
  top_overdue: FeeRow[];
  currency: string;
}
export interface FeePage {
  count: number; page: number; page_size: number; pages: number;
  currency: string; results: FeeRow[];
}
export interface FeeListParams {
  status?: string; q?: string; page?: number; page_size?: number; student?: string;
}
export const listCharges = async (params: FeeListParams = {}) =>
  (await apiClient.get<FeePage>("/fees/charges/", { params })).data;
export const feeSummary = async () => (await apiClient.get<FeeSummary>("/fees/summary/")).data;
export const myFees = async (params: FeeListParams = {}) =>
  (await apiClient.get<FeePage>("/fees/my/", { params })).data;
export const createCharge = async (i: {
  title: string;
  amount: string;
  discount_amount?: string;
  discount_reason?: string;
  due_date: string;
  group_id?: string;
  student_id?: string;
}) => (await apiClient.post("/fees/charges/", i)).data;
export const recordPayment = async (id: string, amount: string, method: string) =>
  (await apiClient.post(`/fees/charges/${id}/payments/`, { amount, method })).data;
export const cancelCharge = async (
  id: string, reason: string, confirmPaidVoid = false,
) => (await apiClient.post<FeeRow>(`/fees/charges/${id}/cancel/`, {
  reason, confirm_paid_void: confirmPaidVoid,
})).data;

export interface ReminderDrafts {
  drafts: { parent_id: string; parent: string; total: string; currency?: string; message: string }[];
  students_without_parent: number;
}
export const reminderDrafts = async () =>
  (await apiClient.get<ReminderDrafts>("/fees/reminders/")).data;

// --- Announcements, my attendance, absence excuses, gradebook ---
export type AnnouncementAudience =
  | "SCHOOL" | "STUDENTS" | "PARENTS" | "TEACHERS"
  | "GROUP" | "GROUP_PARENTS" | "GROUP_ALL";
export interface Announcement {
  id: string; title: string; body: string; audience: AnnouncementAudience;
  group_id: string | null; group_name: string | null;
  sender: string; sender_role: string; mine: boolean; is_recipient: boolean;
  read_at: string | null; recipient_count: number; created_at: string;
}
export const listAnnouncements = async () =>
  (await apiClient.get<Announcement[]>("/messaging/announcements/")).data;
export const sendAnnouncement = async (i: {
  title: string; body: string; audience: AnnouncementAudience; group_id?: string;
}) => (await apiClient.post<Announcement>("/messaging/announcements/", i)).data;
export const markAnnouncementRead = async (id: string) =>
  apiClient.post(`/messaging/announcements/${id}/read/`);
export const deleteAnnouncement = async (id: string) =>
  (await apiClient.delete<{ deleted?: boolean }>(`/messaging/announcements/${id}/`)).data;

export interface MyAttendance {
  student_id: string; student: string;
  summary: { total: number; present: number; late: number; absent: number; excused: number; percentage: number | null };
  records: { id: string; date: string; start_time: string; end_time: string; group_name: string; course_name: string | null; status: string; check_in_at: string | null }[];
}
export const myAttendance = async (studentId?: string) =>
  (await apiClient.get<MyAttendance>("/attendance/my/", { params: studentId ? { student: studentId } : {} })).data;

export interface AbsenceExcuse {
  id: string; student_id: string; student: string; parent: string;
  date_from: string; date_to: string; reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  review_note: string; reviewed_by: string | null; created_at: string;
}
export const listExcuses = async (studentId?: string) =>
  (await apiClient.get<AbsenceExcuse[]>("/attendance/excuses/", { params: studentId ? { student: studentId } : {} })).data;
export const submitExcuse = async (i: { student_id: string; date_from: string; date_to: string; reason: string }) =>
  (await apiClient.post<AbsenceExcuse>("/attendance/excuses/", i)).data;
export const reviewExcuse = async (id: string, status: "APPROVED" | "REJECTED", note: string) =>
  (await apiClient.post<AbsenceExcuse>(`/attendance/excuses/${id}/review/`, { status, note })).data;

export interface Gradebook {
  groups: { id: string; name: string; grade_name: string }[];
  group: { id: string; name: string; grade_name: string } | null;
  assessments: { id: string; title: string }[];
  students: {
    student_id: string; student: string; student_code: string | null;
    attendance: { total: number; present: number; late: number; absent: number; excused: number; percentage: number | null };
    exams: { graded: number; avg_percentage: number | null };
    cells: Record<string, number>;
  }[];
}
export const getGradebook = async (groupId?: string) =>
  (await apiClient.get<Gradebook>("/teacher/gradebook/", { params: groupId ? { group: groupId } : {} })).data;
