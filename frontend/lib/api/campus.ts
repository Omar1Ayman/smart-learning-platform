import { apiClient } from "@/lib/api/client";

/** Best-effort Arabic message from a DRF error. The API wraps errors as {error:{detail:...}};
 *  detail may be a string, a list, or field -> messages. */
export function apiMessage(e: unknown, fallback: string): string {
  const flat = (v: unknown): string[] => {
    if (typeof v === "string") return [v];
    if (Array.isArray(v)) return v.flatMap(flat);
    if (v && typeof v === "object") return Object.entries(v).flatMap(([k, x]) => (k === "status" ? [] : flat(x)));
    return [];
  };
  const data = (e as { response?: { data?: unknown } })?.response?.data;
  const parts = flat(data);
  return parts.length ? parts.join(" ") : fallback;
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
export const listSlots = async () => (await apiClient.get<Slot[]>("/timetable/")).data;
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
  paid: string;
  remaining: string;
  due_date: string;
  status: "PAID" | "PARTIAL" | "UNPAID" | "OVERDUE";
}
export interface FeeSummary {
  billed: string;
  collected: string;
  outstanding: string;
  collection_rate: number | null;
  by_status: Record<string, number>;
  top_overdue: FeeRow[];
}
export const listCharges = async (status?: string) =>
  (await apiClient.get<FeeRow[]>("/fees/charges/", { params: status ? { status } : {} })).data;
export const feeSummary = async () => (await apiClient.get<FeeSummary>("/fees/summary/")).data;
export const myFees = async () => (await apiClient.get<FeeRow[]>("/fees/my/")).data;
export const createCharge = async (i: {
  title: string;
  amount: string;
  due_date: string;
  group_id?: string;
  student_id?: string;
}) => (await apiClient.post("/fees/charges/", i)).data;
export const recordPayment = async (id: string, amount: string, method: string) =>
  (await apiClient.post(`/fees/charges/${id}/payments/`, { amount, method })).data;

export interface ReminderDrafts {
  drafts: { parent_id: string; parent: string; total: string; message: string }[];
  students_without_parent: number;
}
export const reminderDrafts = async () =>
  (await apiClient.get<ReminderDrafts>("/fees/reminders/")).data;
