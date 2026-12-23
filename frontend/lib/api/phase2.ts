import { apiClient } from "@/lib/api/client";

// ---- Homework ----
export interface Submission {
  id: string; homework_id: string; student_id: string; student: string;
  text: string; attachment_url: string; status: string; submitted_at: string;
  score: string | null; feedback: string; graded_at: string | null;
}
export interface HomeworkRow {
  id: string; title: string; description: string; group_id: string; group: string;
  subject: string | null; due_at: string; max_score: string; allow_late: boolean;
  status: string; created_by: string | null; created_at: string;
  submission_counts?: { enrolled: number; submitted: number; graded: number; late: number; missing: number };
  my_submission?: Submission | null;
  children_submissions?: Submission[];
  children?: { student_id: string; student: string; submitted: boolean }[];
  students?: { student_id: string; student: string; submission: Submission | null }[];
}
export const listHomework = async () =>
  (await apiClient.get<HomeworkRow[]>("/homework/")).data;
export const getHomework = async (id: string) =>
  (await apiClient.get<HomeworkRow>(`/homework/${id}/`)).data;
export const createHomework = async (i: {
  title: string; description: string; group_id: string; due_at: string;
  max_score: string; allow_late: boolean;
}) => (await apiClient.post<HomeworkRow>("/homework/", i)).data;
export const submitHomework = async (id: string, text: string, attachment_url: string) =>
  (await apiClient.post<Submission>(`/homework/${id}/submit/`, { text, attachment_url })).data;
export const gradeHomework = async (hwId: string, subId: string, score: string, feedback: string) =>
  (await apiClient.post<Submission>(`/homework/${hwId}/submissions/${subId}/grade/`, { score, feedback })).data;
export interface DeleteHomeworkResult {
  deleted?: boolean; archived?: boolean; detail?: string;
}
export const deleteHomework = async (id: string) =>
  (await apiClient.delete<DeleteHomeworkResult>(`/homework/${id}/`)).data;
export const setHomeworkStatus = async (id: string, status: string) =>
  (await apiClient.patch<HomeworkRow>(`/homework/${id}/`, { status })).data;

// ---- Admissions ----
export interface AdmissionRow {
  id: string; student_name: string; guardian_name: string; guardian_phone: string;
  guardian_email: string; desired_grade: string | null; desired_group: string | null;
  notes: string; status: string; admin_notes: string; tracking_code: string;
  converted_student_id: string | null; created_at: string;
}
export interface AdmissionPage {
  count: number; page: number; page_size: number; pages: number; results: AdmissionRow[];
}
export const listAdmissions = async (params: {
  status?: string; q?: string; page?: number; page_size?: number;
} = {}) => (await apiClient.get<AdmissionPage>("/admissions/", { params })).data;
export const updateAdmission = async (id: string, i: { status?: string; admin_notes?: string }) =>
  (await apiClient.patch<AdmissionRow>(`/admissions/${id}/`, i)).data;
export interface ConvertedAdmission extends AdmissionRow {
  student_code: string; enrolled: boolean;
  parent_link_status: "created_and_linked" | "linked_existing" | "manual_review";
  parent_id: string | null;
}
export const archiveAdmission = async (id: string) =>
  (await apiClient.delete<AdmissionRow>(`/admissions/${id}/`)).data;
export const convertAdmission = async (id: string) =>
  (await apiClient.post<ConvertedAdmission>(`/admissions/${id}/convert/`, {})).data;
export const applyAdmission = async (slug: string, i: Record<string, string>) =>
  (await apiClient.post<{ tracking_code: string; status: string; detail: string }>(
    `/admissions/apply/${slug}/`, i)).data;
export const admissionStatus = async (code: string, phone: string) =>
  (await apiClient.get<{ school: string; student_name: string; status: string; status_label: string }>(
    "/admissions/status/", { params: { code, phone } })).data;

// ---- AI assistant ----
export interface DraftQuestion {
  text: string; question_type: string; difficulty: string;
  accepted_answers: string[]; options: { text: string; is_correct: boolean }[];
  explanation: string;
}
export interface AIJob {
  id: string; source_title: string; mode: string; mode_label: string; status: string;
  draft_questions: DraftQuestion[]; review_note: string;
  created_question_ids: string[]; requested_by: string | null; created_at: string;
  detail?: string;
}
export interface AIHome {
  mode: string; mode_label: string; monthly_limit: number;
  used_this_month: number; jobs: AIJob[];
}
export const aiHome = async () => (await apiClient.get<AIHome>("/ai-assistant/")).data;
export const aiGenerate = async (i: { source_title: string; source_text: string; count: number; difficulty: string }) =>
  (await apiClient.post<AIJob>("/ai-assistant/", i)).data;
export const aiEditDrafts = async (id: string, draft_questions: DraftQuestion[]) =>
  (await apiClient.patch<AIJob>(`/ai-assistant/${id}/review/`, { draft_questions })).data;
export const aiReview = async (id: string, action: "approve" | "reject", bank_id?: string) =>
  (await apiClient.post<AIJob>(`/ai-assistant/${id}/review/`, { action, bank_id })).data;

// ---- Fees invoice / installments ----
export interface Invoice {
  id: string; school: string; student: string; title: string; amount: string;
  discount_amount: string; discount_reason: string; net_amount: string;
  invoice_number: string; paid: string; remaining: string; due_date: string;
  status: string; note: string; currency: string; guardian?: string;
  cancelled_at?: string | null; cancel_reason?: string;
  payments: { id: string; receipt_number: string; amount: string; paid_on: string; method: string; reference: string }[];
  installments: { id: string; sequence: number; amount: string; paid: string; remaining: string; due_date: string; status: string }[];
}
export const getInvoice = async (chargeId: string) =>
  (await apiClient.get<Invoice>(`/fees/charges/${chargeId}/invoice/`)).data;
export const createInstallments = async (chargeId: string, count: number, first_due: string, interval_days: number) =>
  (await apiClient.post(`/fees/charges/${chargeId}/installments/`, { count, first_due, interval_days })).data;

// ---- Notification center ----
export interface NotifPrefs {
  in_app: boolean; email: boolean; push: boolean; whatsapp: boolean;
  muted_types: string[]; channels_live: string[]; channels_note: string;
}
export const notifCenter = async () =>
  (await apiClient.get<{ unread_total: number; unread_by_type: Record<string, number>; channels_live: string[]; channels_pending: string[] }>(
    "/notifications/center/")).data;
export const notifPrefs = async () =>
  (await apiClient.get<NotifPrefs>("/notifications/preferences/")).data;
export const updateNotifPrefs = async (i: Partial<NotifPrefs>) =>
  (await apiClient.patch<NotifPrefs>("/notifications/preferences/", i)).data;
