"use client";
import { isolateCode, formatNumber } from "@/lib/utils/numbers";

import { usePlatformBranding } from "@/lib/api/platformBranding";

import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { QuickCreateModal } from "@/components/common/QuickCreateModal";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ListPage } from "@/components/ui/ListPage";
import { SortableTh } from "@/components/ui/SortableTh";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ViewToggle } from "@/components/ui/ViewToggle";
import { Upload, User } from "@/components/ui/icons";
import { initialsFromName } from "@/lib/utils/initials";
import { arabicPlural } from "@/lib/utils/arabicPlural";
import { InvitationLinkModal } from "@/components/users/InvitationPanel";
import { UserEditForm } from "@/components/users/UserEditForm";
import { UserForm } from "@/components/users/UserForm";

import { listGrades } from "@/lib/api/grades";
import { listGroups } from "@/lib/api/groups";
import { createEnrollment } from "@/lib/api/enrollments";
import {
  createUser,
  deleteUser,
  listUsers,
  resendUserInvitation,
  resetUserPasswordLink,
  updateUser,
  type UserUpdateInput,
} from "@/lib/api/users";

import { useCanWrite } from "@/lib/auth/useCanWrite";
import { useAuthStore } from "@/lib/auth/store";
import { PageShell } from "@/components/ui/PageShell";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { useTableSort } from "@/lib/hooks/useTableSort";
import { useUrlState } from "@/lib/hooks/useUrlState";
import { useViewMode } from "@/lib/hooks/useViewMode";
import { userContactLabel } from "@/lib/utils/identity";
import { toastError, toastSuccess } from "@/lib/utils/toast";
import type { UserFormValues } from "@/lib/validation/schemas";

const PAGE_SIZE = 25;

interface StudentRow {
  id: string;
  email: string | null;
  phone: string;
  first_name: string;
  last_name: string;
  role: string;
  is_active: boolean;
  password_setup_pending?: boolean;
  student_code?: string | null;
  parent_name?: string;
  parent_email?: string;
  parent_phone?: string;
  current_grade_name?: string | null;
  current_group_name?: string | null;
}

// ============================================================================
// Shared UI Components (نفس تصميم صفحة الفريق)
// ============================================================================

interface MetricCardProps {
  label: string;
  value: number;
  description: string;
  icon: string;
  accent: "blue" | "green" | "violet" | "amber";
}

function MetricCard({ label, value, description, icon, accent }: MetricCardProps) {
  const accentStyles = {
    blue: { icon: "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300", border: "hover:border-blue-200 dark:hover:border-blue-500/30" },
    green: { icon: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300", border: "hover:border-emerald-200 dark:hover:border-emerald-500/30" },
    violet: { icon: "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300", border: "hover:border-violet-200 dark:hover:border-violet-500/30" },
    amber: { icon: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300", border: "hover:border-amber-200 dark:hover:border-amber-500/30" },
  };

  const styles = accentStyles[accent];

  return (
    <div className={`card group min-w-0 p-3 sm:p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card-hover ${styles.border}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-ink-400 sm:text-sm">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-ink tabular-nums sm:text-3xl">
            {formatNumber(value)}
          </p>
        </div>
        <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-lg transition-transform duration-200 group-hover:scale-110 ${styles.icon}`} aria-hidden="true">
          {icon}
        </div>
      </div>
      <p className="mt-3 truncate text-[11px] text-ink-400 sm:text-xs">{description}</p>
    </div>
  );
}

function MemberAvatar({ name, size = "normal" }: { name: string; size?: "normal" | "large" }) {
  const dimensions = size === "large" ? "h-12 w-12 text-base" : "h-10 w-10 text-sm";
  const initials = initialsFromName(name);
  return (
    <div
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-xl bg-gradient-to-br from-ink to-ink-600 font-bold text-paper shadow-sm ${dimensions}`}
    >
      {initials || <User className="h-5 w-5" />}
    </div>
  );
}

function TeamSkeleton() {
  return (
    <div className="card overflow-hidden">
      <div className="hidden md:block">
        <div className="flex gap-4 border-b border-line bg-ink-50/50 px-5 py-4">
          {[25, 15, 20, 20, 5].map((width, index) => (
            <div key={index} className="h-3 animate-pulse rounded bg-ink-100 dark:bg-white/10" style={{ width: `${width}%` }} />
          ))}
        </div>
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="flex items-center gap-4 border-b border-line px-5 py-4 last:border-0">
            <div className="h-10 w-10 animate-pulse rounded-xl bg-ink-100 dark:bg-white/10" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-36 animate-pulse rounded bg-ink-100 dark:bg-white/10" />
              <div className="h-2.5 w-48 animate-pulse rounded bg-ink-50 dark:bg-white/5" />
            </div>
            <div className="h-6 w-16 animate-pulse rounded-full bg-ink-100 dark:bg-white/10" />
            <div className="h-6 w-16 animate-pulse rounded-full bg-ink-100 dark:bg-white/10" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3 p-3 md:hidden">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="flex items-center gap-3 rounded-xl border border-line p-3">
            <div className="h-11 w-11 animate-pulse rounded-xl bg-ink-100 dark:bg-white/10" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-32 animate-pulse rounded bg-ink-100 dark:bg-white/10" />
              <div className="h-2.5 w-40 animate-pulse rounded bg-ink-50 dark:bg-white/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function getStudentName(student: StudentRow) {
  return [student.first_name, student.last_name].filter(Boolean).join(" ").trim() || "بدون اسم";
}


// ============================================================================
// Main Page
// ============================================================================

export default function StudentsPage() {
  const { branding } = usePlatformBranding();
  const queryClient = useQueryClient();
  const router = useRouter();
  const canWrite = useCanWrite();
  const role = useAuthStore((s) => s.user?.role);
  // Teacher scoping (UI guard; backend enforces too): the school-wide
  // student list is OWNER/ADMIN only. A teacher reaches a single student
  // from their class/assessment, never the whole-school roster here.
  const canViewRoster = role === "OWNER" || role === "ADMIN";
  const [page, setPage] = useUrlState("p", "1");
  const pageNum = Math.max(1, parseInt(page, 10) || 1);

  // --- Filters ---
  const [statusFilter, setStatusFilter] = useUrlState("status", "");
  const [gradeFilter, setGradeFilter] = useUrlState("grade", "");
  const [groupFilter, setGroupFilter] = useUrlState("group", "");
  const [searchUrl, setSearchUrl] = useUrlState("q", "");

  const [searchInput, setSearchInput] = useState(searchUrl);
  const debouncedSearch = useDebouncedValue(searchInput, 300);

  const [viewMode, setViewMode] = useViewMode("table");
  const { ordering, field: sortField, dir: sortDir, toggle: toggleSort } =
    useTableSort("first_name");

  useEffect(() => setSearchInput(searchUrl), [searchUrl]);
  useEffect(() => {
    if (debouncedSearch !== searchUrl) setSearchUrl(debouncedSearch);
  }, [debouncedSearch, searchUrl, setSearchUrl]);

  // --- Modals & Actions ---
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<StudentRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudentRow | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);
  const [busyToggleId, setBusyToggleId] = useState<string | null>(null);
  const [busyInvitationId, setBusyInvitationId] = useState<string | null>(null);
  const [linkPanel, setLinkPanel] = useState<{
    student: StudentRow;
    url: string | null;
    title: string;
    intro: string;
  } | null>(null);

  // --- Grades & Groups ---
  const { data: grades } = useQuery({ queryKey: ["grades"], queryFn: () => listGrades({ page_size: 200 }), enabled: canViewRoster });
  const { data: groups, isLoading: groupsLoading, isError: groupsError } = useQuery({ queryKey: ["groups"], queryFn: () => listGroups({ page_size: 200 }), enabled: canViewRoster });

  const filteredGroups = useMemo(() => {
    if (!groups?.results) return [];
    if (!gradeFilter) return groups.results;
    return groups.results.filter((group) => group.grade === gradeFilter);
  }, [groups, gradeFilter]);

  // --- Query (real pagination: one page at a time, shareable via ?p=) ---
  const q = useQuery({
    queryKey: ["students", pageNum, debouncedSearch, statusFilter, gradeFilter, groupFilter, ordering],
    queryFn: () =>
      listUsers("STUDENT", {
        page: pageNum,
        page_size: PAGE_SIZE,
        search: debouncedSearch || undefined,
        is_active: statusFilter === "active" ? true : statusFilter === "inactive" ? false : undefined,
        grade: gradeFilter || undefined,
        group: groupFilter || undefined,
        ordering,
      }),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    enabled: canViewRoster,
  });

  const allItems = useMemo(
    () => (q.data?.results ?? []) as unknown as StudentRow[],
    [q.data]
  );

  const totalCount = q.data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const isRefreshing = q.isFetching && !q.isLoading;

  const loadedActiveCount = useMemo(() => allItems.filter((s) => s.is_active).length, [allItems]);
  const loadedInactiveCount = allItems.length - loadedActiveCount;

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["students"] });
    await queryClient.invalidateQueries({ queryKey: ["enrollments"] });
    await queryClient.invalidateQueries({ queryKey: ["groups"] });
  };

  useEffect(() => {
    if (!q.isLoading && totalCount > 0 && pageNum > totalPages) setPage(String(totalPages));
  }, [pageNum, totalPages, totalCount, q.isLoading, setPage]);

  // --- Actions ---
  function clearFilters() {
    setSearchInput("");
    setSearchUrl("");
    setStatusFilter("");
    setGradeFilter("");
    setGroupFilter("");
    setPage("1");
  }

  const hasActiveFilter = !!searchUrl || statusFilter !== "" || gradeFilter !== "" || groupFilter !== "";

  async function handleCreate(
    values: UserFormValues,
    extras: { group?: string }
  ) {
    const created = await createUser({ ...values, role: "STUDENT" });
    // Context prefill: the group chosen in the form (or the group filter
    // being viewed) enrolls the new student right away, otherwise they
    // would vanish behind the active filter and look like create failed.
    const groupId = extras.group ?? (groupFilter || undefined);
    if (groupId) {
      try {
        await createEnrollment({ student: created.id, group: groupId });
      } catch {
        toastError(new Error(""), "أُنشئ الطالب لكن تعذّر تسجيله في المجموعة المحددة؛ سجّله من صفحة التسجيلات.");
      }
    }
    await invalidate();
    // Returning the record swaps the form to the success panel with the
    // student code + activation link; the modal stays open until "تم".
    return created;
  }

  async function handleUpdate(values: UserUpdateInput) {
    if (!editTarget) return;
    await updateUser(editTarget.id, values);
    await invalidate();
    toastSuccess("تم تحديث بيانات الطالب");
    setEditTarget(null);
  }

  async function handleToggleActive(student: StudentRow) {
    if (busyToggleId) return;
    setBusyToggleId(student.id);
    try {
      await updateUser(student.id, { is_active: !student.is_active });
      await invalidate();
      toastSuccess(student.is_active ? "تم تعطيل حساب الطالب" : "تم تفعيل حساب الطالب");
    } catch (error) {
      toastError(error, "تعذّر تحديث حالة الطالب.");
    } finally {
      setBusyToggleId(null);
    }
  }

  async function handleResendInvitation(student: StudentRow) {
    if (!student.password_setup_pending || busyInvitationId) return;
    setBusyInvitationId(student.id);
    try {
      const result = await resendUserInvitation(student.id);
      setLinkPanel({
        student,
        url: result.invitation_url ?? null,
        title: "رابط تفعيل الحساب",
        intro: "أرسل هذا الرابط للطالب أو ولي أمره لتعيين كلمة المرور، مع كود الطالب لتسجيل الدخول.",
      });
    } catch (error) {
      toastError(error, "تعذّر إعادة إرسال الدعوة.");
    } finally {
      setBusyInvitationId(null);
    }
  }

  async function handleResetPasswordLink(student: StudentRow) {
    if (busyInvitationId) return;
    setBusyInvitationId(student.id);
    try {
      const result = await resetUserPasswordLink(student.id);
      setLinkPanel({
        student,
        url: result.invitation_url ?? null,
        title: "رابط إعادة تعيين كلمة المرور",
        intro: "أرسل هذا الرابط للطالب أو ولي أمره عبر واتساب لتعيين كلمة مرور جديدة.",
      });
    } catch (error) {
      toastError(error, "تعذّر إنشاء رابط إعادة تعيين كلمة المرور.");
    } finally {
      setBusyInvitationId(null);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setBusyDelete(true);
    try {
      const result = await deleteUser(deleteTarget.id);
      await invalidate();
      toastSuccess(
        result.detail ??
          (result.guardian_deactivated
            ? "تم حذف الطالب، وعُطّل حساب ولي الأمر لأنه لم يعد مرتبطًا بأي طالب"
            : result.guardian_kept
              ? "تم حذف الطالب، وبقي حساب ولي الأمر مفعّلًا لأنه مرتبط بطلاب آخرين"
              : "تم حذف الطالب")
      );
      setDeleteTarget(null);
    } catch (error) {
      toastError(error, "تعذّر حذف الطالب.");
    } finally {
      setBusyDelete(false);
    }
  }

  const rowActions = (student: StudentRow) => [
    ...(student.password_setup_pending
      ? [
          {
            label:
              busyInvitationId === student.id
                ? "جارٍ إرسال الدعوة..."
                : "إعادة إرسال رابط تعيين كلمة المرور",
            onClick: () => handleResendInvitation(student),
          },
        ]
      : []),
    ...(!student.password_setup_pending
      ? [
          {
            label:
              busyInvitationId === student.id
                ? "جارٍ إنشاء الرابط..."
                : "رابط إعادة تعيين كلمة المرور",
            onClick: () => handleResetPasswordLink(student),
          },
        ]
      : []),
    { label: "عرض الملف", onClick: () => router.push(`/students/${student.id}`) },
    { label: "تعديل البيانات", onClick: () => setEditTarget(student) },
    { label: "بطاقة الطالب", onClick: () => router.push(`/students/${student.id}/card`) },
    {
      label: busyToggleId === student.id ? "جارٍ التحديث…" : student.is_active ? "تعطيل الحساب" : "تفعيل الحساب",
      onClick: () => handleToggleActive(student),
    },
    { label: "حذف الطالب", variant: "danger" as const, onClick: () => setDeleteTarget(student) },
  ];

  const description = q.isLoading
    ? "جارٍ تحميل بيانات الطلاب..."
    : totalCount > 0
      ? hasActiveFilter
        ? `${arabicPlural(totalCount, { zero: "لا نتائج", one: "نتيجة مطابقة", two: "نتيجتان مطابقتان", few: "نتائج مطابقة", many: "نتيجة مطابقة" })}`
        : `${arabicPlural(totalCount, { zero: "لا طلاب", one: "طالب مسجل", two: "طالبان مسجلان", few: "طلاب مسجلون", many: "طالبًا مسجلًا" })}`
      : "إدارة الطلاب وبياناتهم الأكاديمية وأولياء أمورهم";

  if (!canViewRoster) {
    return (
      <PageShell
        title={branding.copy_texts.users_students_title}
        isError
        errorMessage={
          role === "TEACHER"
            ? "قائمة طلاب المدرسة كاملة متاحة للإدارة فقط. افتح ملف طالب محدد من فصلك أو من نتائج امتحانك."
            : "هذا القسم متاح فقط لمالك المؤسسة والمسؤولين."
        }
        isEmpty={false}
        isLoading={false}
      >
        {null}
      </PageShell>
    );
  }

  // --- Render ---
  return (
    <>
      <ListPage
        title={branding.copy_texts.users_students_title}
        description={description}
        badge={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper-elevated px-2.5 py-1 text-[11px] font-semibold text-ink-500">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            إدارة الطلاب
          </span>
        }
        actions={
          canWrite ? (
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <ButtonLink href="/settings/data" variant="secondary">
                  <Upload size={14} className="me-1.5" /> استيراد
                </ButtonLink>
              <Button onClick={() => setCreateOpen(true)}>
                <span className="me-1.5 text-lg leading-none">+</span> إضافة طالب
              </Button>
            </div>
          ) : undefined
        }
        searchable
        searchValue={searchInput}
        searchPlaceholder="ابحث بالاسم أو رقم الجوال أو البريد أو كود الطالب..."
        onSearchChange={(v) => { setSearchInput(v); setPage("1"); }}
        filters={[
          {
            key: "grade",
            label: "الصف الدراسي",
            value: gradeFilter,
            options: (grades?.results ?? []).map((g) => ({ value: g.id, label: g.name })),
            onChange: (v) => { setGradeFilter(v); setGroupFilter(""); setPage("1"); },
          },
          {
            key: "group",
            label: "المجموعة",
            value: groupFilter,
            // Never present a still-loading/failed fetch as "no groups".
            disabled: groupsLoading || groupsError,
            allLabel: groupsLoading
              ? "جارٍ تحميل المجموعات…"
              : groupsError
                ? "تعذّر تحميل المجموعات"
                : undefined,
            options: filteredGroups.map((g) => ({ value: g.id, label: g.name })),
            onChange: (v) => { setGroupFilter(v); setPage("1"); },
          },
          {
            key: "status",
            label: "حالة الحساب",
            value: statusFilter,
            options: [{ value: "active", label: "نشط" }, { value: "inactive", label: "معطّل" }],
            onChange: (v) => { setStatusFilter(v); setPage("1"); },
          },
        ]}
        hasActiveFilter={hasActiveFilter}
        onClearFilters={clearFilters}
        isLoading={q.isLoading}
        isError={q.isError && !q.data}
        errorMessage="تعذّر تحميل بيانات الطلاب."
        onRetry={() => q.refetch()}
        isEmpty={!q.isLoading && totalCount === 0}
        emptyIcon="👥"
        emptyTitle={hasActiveFilter ? "لا توجد نتائج مطابقة" : "ابدأ بإضافة الطلاب"}
        emptyDescription={hasActiveFilter ? "لم نعثر على طلاب بهذه المواصفات. جرّب تعديل البحث." : "أضف الطلاب يدويًا أو استورد بياناتهم من ملف Excel."}
        emptyAction={
          hasActiveFilter ? (
            <Button variant="secondary" onClick={clearFilters}>مسح الفلاتر</Button>
          ) : canWrite ? (
            <Button onClick={() => setCreateOpen(true)}>+ إضافة أول طالب</Button>
          ) : undefined
        }
        pagination={
          totalPages > 1
            ? {
                page: pageNum,
                totalPages,
                totalItems: totalCount,
                pageSize: PAGE_SIZE,
                onPageChange: (p) => setPage(String(p)),
                isLoading: q.isFetching,
              }
            : undefined
        }
      >
        {/* Overview Cards (مطابقة لصفحة الفريق) */}
        <section aria-label="ملخص الطلاب" className="mb-2 grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
          <MetricCard label="إجمالي النتائج" value={totalCount} description="عدد الطلاب المطابقين للفلاتر" icon="◉" accent="blue" />
          <MetricCard label="في هذه الصفحة" value={allItems.length} description={`صفحة ${formatNumber(pageNum)} من ${formatNumber(totalPages)}`} icon="≡" accent="green" />
          <MetricCard label="حسابات نشطة" value={loadedActiveCount} description="في هذه الصفحة فقط" icon="✓" accent="violet" />
          <MetricCard label="حسابات معطّلة" value={loadedInactiveCount} description="في هذه الصفحة فقط" icon="—" accent="amber" />
        </section>

        {/* Table Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-ink">قائمة الطلاب</h2>
            <p className="mt-1 text-xs text-ink-400">بيانات الطلاب المسجلين وإدارة حساباتهم</p>
          </div>
          <div className="flex items-center gap-2">
            {isRefreshing && (
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-400">
                <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
                تحديث النتائج...
              </span>
            )}
            <span className="rounded-lg bg-ink-50 px-3 py-1.5 text-xs font-semibold text-ink-600 dark:bg-white/5 dark:text-ink-300">
              {arabicPlural(totalCount, { zero: "لا طلاب", one: "طالب", two: "طالبان", few: "طلاب", many: "طالبًا" })}
            </span>
            <ViewToggle value={viewMode} onChange={setViewMode} />
          </div>
        </div>

        {/* Loading */}
        {q.isLoading ? (
          <TeamSkeleton />
        ) : (
          <>
            {/* Desktop Table */}
            <div className={viewMode === "cards" ? "hidden" : "card hidden overflow-hidden md:block"}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-sm">
                  <thead>
                    <tr className="border-b border-line bg-ink-50/70 text-ink-500 dark:bg-white/[0.025]">
                      <SortableTh field="first_name" sortField={sortField} sortDir={sortDir} onToggle={toggleSort} className="px-5">
                        الطالب
                      </SortableTh>
                      <SortableTh field="student_code" sortField={sortField} sortDir={sortDir} onToggle={toggleSort}>
                        الكود
                      </SortableTh>
                      <SortableTh field="_grade_name" sortField={sortField} sortDir={sortDir} onToggle={toggleSort}>
                        الصف والمجموعة
                      </SortableTh>
                      <th scope="col" className="px-4 py-4 text-start text-xs font-semibold">ولي الأمر</th>
                      <SortableTh field="is_active" sortField={sortField} sortDir={sortDir} onToggle={toggleSort}>
                        الحالة
                      </SortableTh>
                      <th scope="col" className="w-14 px-3 py-4 text-center text-xs font-semibold">⋯</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {allItems.map((student) => {
                      const fullName = getStudentName(student);
                      return (
                        <tr
                          key={student.id}
                          onClick={() => router.push(`/students/${student.id}`)}
                          tabIndex={0}
                          role="link"
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              router.push(`/students/${student.id}`);
                            }
                          }}
                          className="group cursor-pointer transition-colors hover:bg-ink-50/70 focus-visible:bg-ink-50/70 dark:hover:bg-white/[0.025]"
                        >
                          {/* Student */}
                          <td className="px-5 py-4">
                            <div className="flex min-w-0 items-center gap-3">
                              <MemberAvatar name={fullName} />
                              <div className="min-w-0">
                                <p className="max-w-[230px] truncate font-semibold text-ink transition-colors group-hover:text-accent">
                                  {fullName}
                                </p>
                                <p dir="ltr" className="mt-1 max-w-[250px] truncate text-start text-xs text-ink-400">
                                  {student.phone || student.email || "بدون جوال أو بريد"}
                                </p>
                                {student.phone && student.email && (
                                  <p dir="ltr" className="mt-0.5 max-w-[250px] truncate text-start text-[11px] text-ink-300">
                                    {student.email}
                                  </p>
                                )}
                                {student.password_setup_pending && (
                                  <span className="mt-1 inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">
                                    بانتظار تعيين كلمة المرور
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Code */}
                          <td className="px-4 py-4">
                            {student.student_code ? (
                              <span className="inline-flex rounded-lg bg-ink-50 px-2.5 py-1.5 font-mono text-xs font-medium text-ink-700">
                                {student.student_code}
                              </span>
                            ) : (
                              <span className="text-ink-300">—</span>
                            )}
                          </td>

                          {/* Grade & Group */}
                          <td className="px-4 py-4">
                            {student.current_grade_name || student.current_group_name ? (
                              <div className="flex flex-col gap-1">
                                {student.current_grade_name && (
                                  <span className="font-medium text-ink-700">{student.current_grade_name}</span>
                                )}
                                {student.current_group_name && (
                                  <span className="text-xs text-ink-400">{isolateCode(student.current_group_name)}</span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-ink-300">غير محدد</span>
                            )}
                          </td>

                          {/* Parent */}
                          <td className="px-4 py-4">
                            {student.parent_name || student.parent_email || student.parent_phone ? (
                              <div className="flex max-w-[190px] flex-col gap-1">
                                {student.parent_name && <span className="truncate text-xs font-medium text-ink-700">{student.parent_name}</span>}
                                {student.parent_email && <span dir="ltr" className="truncate text-start text-xs text-ink-400">{student.parent_email}</span>}
                                {student.parent_phone && <span dir="ltr" className="text-start text-xs text-ink-400">{student.parent_phone}</span>}
                              </div>
                            ) : (
                              <span className="text-xs text-ink-300">غير مسجل</span>
                            )}
                          </td>

                          {/* Status */}
                          <td className="px-4 py-4">
                            <div className="flex flex-col items-start gap-1.5">
                              <StatusBadge variant={student.is_active ? "success" : "danger"} withDot>
                                {student.is_active ? "نشط" : "معطّل"}
                              </StatusBadge>
                              {student.password_setup_pending && (
                                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">
                                  دعوة معلّقة
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Actions */}
                          <td className="px-3 py-4">
                            <div className="flex justify-center" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                              {canWrite && <ActionMenu items={rowActions(student)} />}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Table Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-ink-50/30 px-5 py-3 dark:bg-white/[0.015]">
                <p className="text-xs text-ink-400">
                  عرض <span className="font-semibold text-ink">{formatNumber(allItems.length)}</span> من <span className="font-semibold text-ink">{formatNumber(totalCount)}</span> طالب
                </p>
                {totalPages > 1 && <span className="text-xs text-ink-400">صفحة {formatNumber(pageNum)} من {formatNumber(totalPages)}</span>}
              </div>
            </div>

            {/* Mobile / Cards View */}
            <ul
              className={`flex flex-col gap-3 ${
                viewMode === "cards" ? "md:grid md:grid-cols-2 xl:grid-cols-3" : "md:hidden"
              }`}
            >
              {allItems.map((student) => {
                const fullName = getStudentName(student);
                return (
                  <li
                    key={student.id}
                    onClick={() => router.push(`/students/${student.id}`)}
                    className="card overflow-hidden p-4 cursor-pointer transition-all active:scale-[0.99] hover:border-ink-300"
                  >
                    <div className="flex items-start gap-3">
                      <MemberAvatar name={fullName} size="large" />
                      <div className="min-w-0 flex-1 pt-0.5">
                        <p className="truncate text-sm font-bold text-ink">{fullName}</p>
                        <p dir="ltr" className="mt-1 truncate text-start text-xs text-ink-400">{student.phone || student.email || "بدون جوال أو بريد"}</p>
                        {student.phone && student.email && (
                          <p dir="ltr" className="mt-0.5 truncate text-start text-[11px] text-ink-300">{student.email}</p>
                        )}
                        {student.student_code && <p className="mt-1 font-mono text-[11px] text-ink-500">{student.student_code}</p>}
                      </div>
                      {canWrite && (
                        <div className="shrink-0" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                          <ActionMenu items={rowActions(student)} />
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                      <StatusBadge variant={student.is_active ? "success" : "danger"} withDot>
                        {student.is_active ? "نشط" : "معطّل"}
                      </StatusBadge>
                      {student.password_setup_pending && (
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">
                          دعوة معلّقة
                        </span>
                      )}
                      {student.current_grade_name && (
                        <span className="inline-flex items-center rounded-lg bg-accent/10 px-2.5 py-1 text-[11px] font-medium text-accent-dark">
                          {student.current_grade_name}
                        </span>
                      )}
                      {student.current_group_name && (
                        <span className="inline-flex items-center rounded-lg bg-ink-50 px-2.5 py-1 text-[11px] text-ink-600">
                          {isolateCode(student.current_group_name)}
                        </span>
                      )}
                    </div>

                    {(student.parent_name || student.parent_email || student.parent_phone) && (
                      <div className="mt-3 rounded-xl bg-ink-50/70 p-3">
                        <p className="mb-2 text-[11px] font-semibold text-ink-500">بيانات ولي الأمر</p>
                        {student.parent_name && <p className="text-xs font-medium text-ink-700">{student.parent_name}</p>}
                        {student.parent_email && <p dir="ltr" className="mt-1 break-all text-start text-xs text-ink-500">{student.parent_email}</p>}
                        {student.parent_phone && <p dir="ltr" className="mt-1 text-start text-xs text-ink-500">{student.parent_phone}</p>}
                      </div>
                    )}

                    <div className="mt-3 flex items-center justify-end gap-1 text-[11px] font-medium text-ink-400">
                      عرض التفاصيل <span aria-hidden="true">←</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {/* Background Refresh Error */}
        {q.isError && q.data && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-500/20 dark:bg-red-500/5">
            <p className="text-xs text-red-700 dark:text-red-300">تعذّر تحديث بعض البيانات. قد تكون النتائج المعروضة قديمة.</p>
            <Button size="sm" variant="secondary" onClick={() => q.refetch()}>إعادة المحاولة</Button>
          </div>
        )}
      </ListPage>

      {/* Modals */}
      {canWrite && (
        <QuickCreateModal open={createOpen} onClose={() => setCreateOpen(false)} title="إضافة طالب جديد">
          <UserForm onSubmit={handleCreate} onCancel={() => setCreateOpen(false)} fixedRole="STUDENT" defaultGroupId={groupFilter || undefined} />
        </QuickCreateModal>
      )}

      {canWrite && editTarget && (
        <QuickCreateModal open onClose={() => setEditTarget(null)} title="تعديل بيانات الطالب">
          <div className="mb-4 rounded-xl border border-line bg-ink-50/50 p-3 dark:bg-white/[0.025]">
            <p className="text-xs text-ink-400">الطالب المحدد</p>
            <p className="mt-1 truncate text-sm font-semibold text-ink">
              {getStudentName(editTarget)} · <span dir="ltr">{userContactLabel(editTarget)}</span>
            </p>
            <div className="mt-2">
              <StatusBadge variant={editTarget.is_active ? "success" : "danger"} withDot>
                {editTarget.is_active ? "نشط" : "معطّل"}
              </StatusBadge>
            </div>
          </div>
          <UserEditForm
            onSubmit={handleUpdate}
            onCancel={() => setEditTarget(null)}
            initialValues={{
              email: editTarget.email,
              phone: editTarget.phone,
              student_code: editTarget.student_code,
              role: "STUDENT",
              first_name: editTarget.first_name,
              last_name: editTarget.last_name,
              is_active: editTarget.is_active,
              parent_name: editTarget.parent_name,
              parent_email: editTarget.parent_email,
              parent_phone: editTarget.parent_phone,
            }}
          />
        </QuickCreateModal>
      )}

      {linkPanel && (
        <InvitationLinkModal
          open
          onClose={() => setLinkPanel(null)}
          user={{ ...linkPanel.student, role: "STUDENT" }}
          invitationUrl={linkPanel.url}
          title={linkPanel.title}
          intro={linkPanel.intro}
        />
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title="تأكيد حذف الطالب"
        description={deleteTarget ? `هل أنت متأكد من حذف الطالب "${getStudentName(deleteTarget)}"؟ هذا الإجراء قد يؤثر على سجلاته ومحاولاته.` : ""}
        confirmLabel={busyDelete ? "جارٍ الحذف..." : "حذف الطالب"}
        cancelLabel="إلغاء"
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        isPending={busyDelete}
      />
    </>
  );
}
