import { apiClient } from "@/lib/api/client";
import type { Paginated, Role } from "@/types";

export interface TenantUser {
  id: string;
  /** Optional since the identity redesign — students may have no email. */
  email: string | null;
  /** Mobile number ("" when unset); primary login for staff/parents. */
  phone: string;
  first_name: string;
  last_name: string;
  role: Role;
  is_active: boolean;
  password_setup_pending?: boolean;
  invitation_url?: string | null;
  guardian_link_status?: string | null;
  student_code?: string | null;
  parent_name?: string;
  parent_email?: string;
  parent_phone?: string;
  created_at?: string;
}

export async function listUsers(
  role?: Role,
  params?: {
    page?: number;
    page_size?: number;
    roleIn?: string;
    search?: string;
    is_active?: boolean;
    grade?: string;
    group?: string;
    course?: string;
    ordering?: string;
  }
) {
  const { data } = await apiClient.get<Paginated<TenantUser>>("/users/", {
    params: {
      ...(role ? { role } : {}),
      ...(params?.roleIn ? { role__in: params.roleIn } : {}),
      ...(params?.search ? { search: params.search } : {}),
      ...(params?.is_active !== undefined ? { is_active: params.is_active } : {}),
      ...(params?.page ? { page: params.page } : {}),
      ...(params?.page_size ? { page_size: params.page_size } : {}),
      ...(params?.ordering ? { ordering: params.ordering } : {}),

      // --- الإصلاح هنا: تمرير الفلاتر للباك إند ---
      ...(params?.grade ? { grade: params.grade } : {}),
      ...(params?.group ? { group: params.group } : {}),
      ...(params?.course ? { course: params.course } : {}),
    },
  });
  return data;
}

export interface UserInput {
  /** Optional: STUDENT needs neither email nor phone (gets a student_code);
   * TEACHER/ADMIN/PARENT need phone or email. */
  email?: string;
  phone?: string;
  role: "ADMIN" | "TEACHER" | "STUDENT" | "PARENT";
  first_name?: string;
  last_name?: string;
  parent_name?: string;
  parent_email?: string;
  parent_phone?: string;
}

export async function createUser(input: UserInput) {
  const { data } = await apiClient.post<TenantUser>("/users/", input);
  return data;
}

export interface InvitationLinkResponse {
  detail: string;
  email?: string | null;
  phone?: string;
  student_code?: string | null;
  invitation_url?: string | null;
}

export async function resendUserInvitation(id: string) {
  const { data } = await apiClient.post<InvitationLinkResponse>(
    `/users/${id}/resend-invitation/`
  );
  return data;
}

/** Admin-assisted password reset: returns a fresh set-password link to hand
 * to the user (e.g. via WhatsApp) when they have no email to recover with. */
export async function resetUserPasswordLink(id: string) {
  const { data } = await apiClient.post<InvitationLinkResponse>(
    `/users/${id}/reset-password-link/`
  );
  return data;
}

export interface UserUpdateInput {
  first_name?: string;
  last_name?: string;
  phone?: string;
  is_active?: boolean;
  parent_name?: string;
  parent_email?: string;
  parent_phone?: string;
}

export async function updateUser(id: string, input: UserUpdateInput) {
  const { data } = await apiClient.patch<TenantUser>(`/users/${id}/`, input);
  return data;
}

export interface DeleteUserResult {
  deleted?: boolean;
  guardian_deactivated?: number;
  guardian_kept?: number;
  detail?: string;
}
export async function deleteUser(id: string): Promise<DeleteUserResult> {
  const { data } = await apiClient.delete<DeleteUserResult>(`/users/${id}/`);
  return data ?? {};
}
