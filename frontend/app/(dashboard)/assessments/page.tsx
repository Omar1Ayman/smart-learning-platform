"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AssessmentCard } from "@/components/assessments/AssessmentCard";
import { StudentAssessmentCard } from "@/components/assessments/StudentAssessmentCard";
import { ActionMenu, type ActionMenuItem } from "@/components/ui/ActionMenu";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ListPage } from "@/components/ui/ListPage";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  approveAssessment,
  archiveAssessment,
  closeAssessment,
  deleteAssessment,
  duplicateAssessment,
  listStaffAssessments,
  listStudentAssessments,
  rejectAssessment,
  startAssessment,
  statusLabel,
} from "@/lib/api/assessments";
import { useAuthStore } from "@/lib/auth/store";
import { usePlatformBranding } from "@/lib/api/platformBranding";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { useUrlState } from "@/lib/hooks/useUrlState";
import { extractErrorMessage, toastError, toastSuccess } from "@/lib/utils/toast";
import { formatNumber, formatDate, formatDateTime, formatTime } from "@/lib/utils/numbers";
import { arabicPlural } from "@/lib/utils/arabicPlural";
import { ASSESSMENT_TYPE_OPTIONS, assessmentTypeLabel } from "@/lib/utils/enumLabels";
import type {
  AssessmentStatus,
  StaffAssessment,
  StudentAssessment,
} from "@/types";

const PAGE_SIZE = 20;


const SORT_OPTIONS = [
  { value: "-created_at", label: "الأحدث أولاً" },
  { value: "created_at", label: "الأقدم أولاً" },
  { value: "title", label: "الاسم (أ-ي)" },
  { value: "-starts_at", label: "الأقرب بدءاً" },
];

const STATUS_TABS = [
  { key: "ALL", label: "الكل" },
  { key: "DRAFT", label: "مسودات" },
  { key: "PENDING_REVIEW", label: "بانتظار المراجعة" },
  { key: "PUBLISHED", label: "منشورة" },
  { key: "CLOSED", label: "مغلقة" },
  { key: "ARCHIVED", label: "مؤرشفة" },
] as const;

type ViewMode = "grid" | "table";
const VIEW_STORAGE_KEY = "assessments_view_mode";

function statusVariant(
  status: AssessmentStatus,
): "success" | "warning" | "neutral" {
  if (status === "PUBLISHED") return "success";
  if (status === "DRAFT" || status === "PENDING_REVIEW") return "warning";
  return "neutral";
}

export default function AssessmentsPage() {
  const role = useAuthStore((s) => s.user?.role);
  return role === "STUDENT" ? <StudentAssessments /> : <StaffAssessments />;
}

// ============================================================
// Student view
// ============================================================

function StudentAssessments() {
  const router = useRouter();
  const { branding } = usePlatformBranding();
  const [startError, setStartError] = useState<string | null>(null);
  const [confirmAssessment, setConfirmAssessment] =
    useState<StudentAssessment | null>(null);

  const q = useQuery({
    queryKey: ["assessments"],
    queryFn: listStudentAssessments,
    refetchInterval: 30_000,
  });

  const queryClient = useQueryClient();
  const startMutation = useMutation({
    mutationFn: startAssessment,
    onSuccess: (attempt) => {
      queryClient.invalidateQueries({ queryKey: ["assessments"] });
      router.push(`/exam/${attempt.id}`);
    },
    onError: (err: unknown) => {
      setStartError(extractErrorMessage(err, "تعذّر بدء الامتحان."));
      toastError(err, "تعذّر بدء الامتحان.");
      setConfirmAssessment(null);
    },
  });

  function handleConfirmStart() {
    if (!confirmAssessment) return;
    if (confirmAssessment.force_fullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    startMutation.mutate(confirmAssessment.id);
  }

  const items = q.data?.results ?? [];

  return (
    <>
      {startError && (
        <div className="mb-4 rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm text-danger">
          {startError}
        </div>
      )}
      <ListPage
        title={branding.copy_texts.exams_title}
        description={branding.copy_texts.exams_student_subtitle}
        isLoading={q.isLoading}
        isError={q.isError}
        errorMessage="تعذّر تحميل الامتحانات."
        onRetry={() => q.refetch()}
        isEmpty={items.length === 0}
        emptyIcon="📝"
        emptyDescription="سيظهر هنا أي امتحان يُنشر ويستهدفك."
        searchable={false}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((a) => (
            <StudentAssessmentCard
              key={a.id}
              assessment={a}
              onStart={() => {
                setStartError(null);
                setConfirmAssessment(a);
              }}
              isStarting={startMutation.isPending}
            />
          ))}
        </div>
      </ListPage>

      {confirmAssessment && (
        <ConfirmDialog
          open
          title={
            confirmAssessment.has_in_progress_attempt
              ? "استئناف الامتحان"
              : "بدء الامتحان"
          }
          description={buildConfirmMessage(confirmAssessment)}
          confirmLabel={
            startMutation.isPending
              ? "..."
              : confirmAssessment.has_in_progress_attempt
                ? "استئناف"
                : "بدء الآن"
          }
          cancelLabel="إلغاء"
          variant="default"
          onConfirm={handleConfirmStart}
          onCancel={() => setConfirmAssessment(null)}
          isPending={startMutation.isPending}
        />
      )}
    </>
  );
}

function buildConfirmMessage(a: StudentAssessment): string {
  if (a.has_in_progress_attempt) {
    return "لديك محاولة قيد التنفيذ. سيتم استئنافها من حيث توقفت.";
  }

  const parts: string[] = ["راجع المدة وعدد المحاولات قبل البدء؛ يبدأ المؤقّت عند تأكيد البدء."];
  const w = a.window;
  if (a.duration_minutes) {
    parts.push(`المدة: ${arabicPlural(a.duration_minutes, { zero: "دقائق", one: "دقيقة", two: "دقيقتان", few: "دقائق", many: "دقيقة" })}.`);
  } else if (a.starts_at || a.ends_at) {
    parts.push(
      `فترة الإتاحة: ${a.starts_at ? `من ${formatDateTime(a.starts_at)}` : ""}${a.ends_at ? ` حتى ${formatDateTime(a.ends_at)}` : ""}.`
    );
  }
  if (a.max_attempts > 0) {
    parts.push(
      `ستُحتسب محاولة رقم ${formatNumber((a.attempts_used ?? a.my_attempts_used ?? 0) + 1)} من ${formatNumber(a.max_attempts)}.`,
    );
  }
  if (w?.latest_entry_at) {
    const t = formatTime(w.latest_entry_at, {
      hour: "2-digit",
      minute: "2-digit",
    });
    parts.push(`آخر وقت للدخول: ${t}.`);
  }
  parts.push("تأكد من استقرار الإنترنت قبل المتابعة.");
  return parts.join(" ");
}

// ============================================================
// Staff view
// ============================================================

function StaffAssessments() {
  const role = useAuthStore((s) => s.user?.role);
  const canReview = role === "OWNER" || role === "ADMIN";
  const router = useRouter();
  const { branding } = usePlatformBranding();
  const queryClient = useQueryClient();

  // ---- URL state ----
  const [page, setPage] = useUrlState("p", "1");
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const [statusTab, setStatusTab] = useUrlState("status", "ALL");
  const [typeFilter, setTypeFilter] = useUrlState("type", "");
  const [sort, setSort] = useUrlState("sort", "-created_at");
  const [searchUrl, setSearchUrl] = useUrlState("q", "");

  const [searchInput, setSearchInput] = useState(searchUrl);
  const debouncedSearch = useDebouncedValue(searchInput, 300);
  useEffect(() => {
    if (debouncedSearch !== searchUrl) setSearchUrl(debouncedSearch);
  }, [debouncedSearch, searchUrl, setSearchUrl]);

  // ---- View mode ----
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (typeof window === "undefined") return "grid";
    return (localStorage.getItem(VIEW_STORAGE_KEY) as ViewMode) || "grid";
  });
  function changeViewMode(v: ViewMode) {
    setViewMode(v);
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, v);
    } catch {
      /* ignore */
    }
  }

  // ---- Delete ----
  const [deleteTarget, setDeleteTarget] = useState<StaffAssessment | null>(
    null,
  );
  const [busyDelete, setBusyDelete] = useState(false);

  const apiStatus: AssessmentStatus | undefined =
    statusTab === "DRAFT" ||
    statusTab === "PENDING_REVIEW" ||
    statusTab === "PUBLISHED" ||
    statusTab === "CLOSED" ||
    statusTab === "ARCHIVED"
      ? statusTab
      : undefined;

  const q = useQuery({
    queryKey: [
      "staff-assessments",
      pageNum,
      debouncedSearch,
      statusTab,
      typeFilter,
      sort,
    ],
    queryFn: () =>
      listStaffAssessments({
        page: pageNum,
        page_size: PAGE_SIZE,
        search: debouncedSearch || undefined,
        status: apiStatus,
        assessment_type: typeFilter || undefined,
        ordering: sort,
      }),
  });

  const items = q.data?.results ?? [];
  const total = q.data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["staff-assessments"] });
    await queryClient.invalidateQueries({ queryKey: ["staff-assessment"] });
    await queryClient.invalidateQueries({ queryKey: ["assessments"] });
  };

  const hasActiveFilter =
    !!searchInput ||
    statusTab !== "ALL" ||
    typeFilter !== "" ||
    sort !== "-created_at";

  function clearFilters() {
    setSearchInput("");
    setSearchUrl("");
    setStatusTab("ALL");
    setTypeFilter("");
    setSort("-created_at");
    setPage("1");
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setBusyDelete(true);
    try {
      await deleteAssessment(deleteTarget.id);
      await invalidate();
      toastSuccess("تم حذف الامتحان");
      setDeleteTarget(null);
    } catch (err) {
      toastError(
        err,
        "تعذّر حذف الامتحان — قد تكون هناك محاولات مسجّلة. أرشفه بدلاً من ذلك.",
      );
    } finally {
      setBusyDelete(false);
    }
  }

  const statusMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "close" | "archive" }) =>
      action === "close" ? closeAssessment(id) : archiveAssessment(id),
    onSuccess: async (_, v) => {
      await invalidate();
      toastSuccess(v.action === "close" ? "أُغلق الامتحان" : "أُرشف الامتحان");
    },
    onError: (err) => toastError(err, "تعذّر تغيير حالة الامتحان."),
  });

  const [rejectTarget, setRejectTarget] = useState<StaffAssessment | null>(null);
  const reviewMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "approve" | "reject" }) =>
      action === "approve" ? approveAssessment(id) : rejectAssessment(id),
    onSuccess: async (_, v) => {
      await invalidate();
      await queryClient.invalidateQueries({ queryKey: ["staff-assessment"] });
      await queryClient.invalidateQueries({ queryKey: ["assessments"] });
      setRejectTarget(null);
      toastSuccess(
        v.action === "approve"
          ? "اعتُمد الامتحان ونُشر للطلاب"
          : "رُفض الامتحان وأُعيد مسودة إلى المعلم"
      );
    },
    onError: (err) => toastError(err, "تعذّر تنفيذ المراجعة."),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => duplicateAssessment(id),
    onSuccess: async (copy) => {
      await invalidate();
      toastSuccess(`تم إنشاء نسخة: ${copy.title}`);
      router.push(`/assessments/${copy.id}/edit`);
    },
    onError: (err) => toastError(err, "تعذّر نسخ الامتحان."),
  });

  function buildActions(a: StaffAssessment): ActionMenuItem[] {
    const canPreview = a.status === "DRAFT" || a.status === "PUBLISHED";
    const canViewAnalytics = a.status === "PUBLISHED";
    return [
      ...(a.status === "PENDING_REVIEW" && canReview
        ? [
            {
              label: "اعتماد ونشر",
              onClick: () => reviewMutation.mutate({ id: a.id, action: "approve" as const }),
              disabled: reviewMutation.isPending,
            },
            {
              label: "رفض وإرجاع مسودة",
              variant: "danger" as const,
              onClick: () => setRejectTarget(a),
              disabled: reviewMutation.isPending,
            },
          ]
        : []),
      {
        label: "عرض / تحرير",
        onClick: () => router.push(`/assessments/${a.id}/edit`),
      },
      ...(a.status === "PUBLISHED"
        ? [
            {
              label: "النتائج",
              onClick: () => router.push(`/assessments/${a.id}/results`),
            },
          ]
        : []),
      ...(canPreview
        ? [
            {
              label: "معاينة كطالب",
              onClick: () => router.push(`/assessments/${a.id}/preview`),
            },
          ]
        : []),
      ...(canViewAnalytics
        ? [
            {
              label: "التحليلات",
              onClick: () => router.push(`/assessments/${a.id}/analytics`),
            },
          ]
        : []),
      ...(a.status === "PUBLISHED"
        ? [{
            label: "إغلاق الامتحان",
            onClick: () => statusMutation.mutate({ id: a.id, action: "close" as const }),
            disabled: statusMutation.isPending,
          }]
        : []),
      ...(a.status !== "ARCHIVED"
        ? [{
            label: "أرشفة الامتحان",
            onClick: () => statusMutation.mutate({ id: a.id, action: "archive" as const }),
            disabled: statusMutation.isPending,
          }]
        : []),
      {
        label: "نسخ الامتحان",
        onClick: () => duplicateMutation.mutate(a.id),
        disabled: duplicateMutation.isPending,
      },
      {
        label: "حذف",
        variant: "danger" as const,
        onClick: () => setDeleteTarget(a),
      },
    ];
  }

  return (
    <>
      <ListPage
        title={branding.copy_texts.exams_title}
        description={branding.copy_texts.exams_staff_subtitle}
        actions={
          <>
            <div className="flex rounded-lg border border-line bg-paper-elevated p-0.5">
              <button
                onClick={() => changeViewMode("grid")}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === "grid"
                    ? "bg-ink text-white dark:bg-accent dark:text-[#111827]"
                    : "text-ink-400 hover:text-ink"
                }`}
                aria-label="عرض شبكة"
                aria-pressed={viewMode === "grid"}
                type="button"
              >
                ⊞
              </button>
              <button
                onClick={() => changeViewMode("table")}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === "table"
                    ? "bg-ink text-white dark:bg-accent dark:text-[#111827]"
                    : "text-ink-400 hover:text-ink"
                }`}
                aria-label="عرض جدول"
                aria-pressed={viewMode === "table"}
                type="button"
              >
                ☰
              </button>
            </div>
            <ButtonLink href="/assessments/new" className="shrink-0">+ إنشاء امتحان</ButtonLink>
          </>
        }
        tabs={STATUS_TABS.map((t) => ({ key: t.key, label: t.label }))}
        activeTab={statusTab}
        onTabChange={(k) => {
          setStatusTab(k);
          setPage("1");
        }}
        searchable
        searchValue={searchInput}
        searchPlaceholder="ابحث بعنوان الامتحان..."
        onSearchChange={setSearchInput}
        filters={[
          {
            key: "type",
            label: "الأنواع",
            value: typeFilter,
            options: ASSESSMENT_TYPE_OPTIONS,
            onChange: (v) => {
              setTypeFilter(v);
              setPage("1");
            },
          },
          {
            key: "sort",
            label: "الترتيب",
            allLabel: null,
            value: sort,
            options: SORT_OPTIONS,
            onChange: (v) => {
              setSort(v || "-created_at");
              setPage("1");
            },
          },
        ]}
        hasActiveFilter={hasActiveFilter}
        onClearFilters={clearFilters}
        isLoading={q.isLoading}
        isError={q.isError}
        errorMessage="تعذّر تحميل الامتحانات."
        onRetry={() => q.refetch()}
        isEmpty={items.length === 0}
        emptyIcon="📝"
        emptyDescription={
          hasActiveFilter
            ? "جرّب مسح الفلاتر أو تعديل البحث."
            : "ابدأ بإنشاء أول امتحان لمؤسستك."
        }
        emptyAction={
          hasActiveFilter ? (
            <Button variant="ghost" onClick={clearFilters}>
              مسح الفلاتر
            </Button>
          ) : (
            <ButtonLink href="/assessments/new">+ إنشاء امتحان</ButtonLink>
          )
        }
        pagination={
          totalPages > 1 && total > 0
            ? {
                page: pageNum,
                totalPages,
                totalItems: total,
                pageSize: PAGE_SIZE,
                onPageChange: (p) => setPage(String(p)),
                isLoading: q.isFetching,
              }
            : undefined
        }
      >
        {viewMode === "grid" ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((a) => (
              <AssessmentCard
                key={a.id}
                assessment={a}
                actions={buildActions(a)}
                reviewPending={reviewMutation.isPending}
                onApprove={(x) => reviewMutation.mutate({ id: x.id, action: "approve" })}
                onReject={(x) => setRejectTarget(x)}
              />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto card">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="border-b border-line bg-ink-50 text-ink-700">
                <tr>
                  <th className="px-4 py-3 font-medium text-start">العنوان</th>
                  <th className="px-4 py-3 font-medium text-start">النوع</th>
                  <th className="px-4 py-3 font-medium text-start">الحالة</th>
                  <th className="px-4 py-3 font-medium text-start">المدة</th>
                  <th className="px-4 py-3 font-medium text-start">
                    تاريخ الإنشاء
                  </th>
                  <th className="w-12 px-2 py-3" aria-label="إجراءات" />
                </tr>
              </thead>
              <tbody>
                {items.map((a) => (
                  <tr
                    key={a.id}
                    className="border-b border-line transition-colors last:border-0 hover:bg-ink-50/30"
                  >
                    <td className="max-w-[220px] px-4 py-3 font-medium text-ink">
                      <Link
                        href={`/assessments/${a.id}/edit`}
                        className="block truncate hover:underline"
                      >
                        {a.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-ink-400">
                      {assessmentTypeLabel(a.assessment_type)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge variant={statusVariant(a.status)}>
                        {statusLabel(a.status)}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3 text-ink-400">
                      {a.duration_minutes
                        ? arabicPlural(a.duration_minutes, { zero: "دقائق", one: "دقيقة", two: "دقيقتان", few: "دقائق", many: "دقيقة" })
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-400">
                      {formatDate(a.created_at)}
                    </td>
                    <td className="px-2 py-3 text-end">
                      <ActionMenu items={buildActions(a)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ListPage>

      <ConfirmDialog
        open={!!rejectTarget}
        title="رفض الامتحان وإرجاعه مسودة"
        description={
          rejectTarget
            ? `سيعود الامتحان "${rejectTarget.title}" مسودة عند المعلم ليعدّله، ولن يظهر للطلاب. يمكنه إعادة إرساله للمراجعة بعد التعديل.`
            : ""
        }
        confirmLabel={reviewMutation.isPending ? "جارٍ الرفض..." : "رفض وإرجاع مسودة"}
        cancelLabel="إلغاء"
        variant="danger"
        onConfirm={() =>
          { if (rejectTarget) reviewMutation.mutate({ id: rejectTarget.id, action: "reject" }); }
        }
        onCancel={() => setRejectTarget(null)}
        isPending={reviewMutation.isPending}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="تأكيد الحذف"
        description={
          deleteTarget
            ? `سيتم حذف الامتحان "${deleteTarget.title}" نهائيًا. ` +
              (deleteTarget.status !== "DRAFT"
                ? "تأكد أنه لا توجد محاولات مسجّلة، وإلا سيرفض النظام الحذف ويقترح الأرشفة."
                : "لا يمكن التراجع.")
            : ""
        }
        confirmLabel={busyDelete ? "جارٍ الحذف..." : "حذف نهائي"}
        cancelLabel="إلغاء"
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        isPending={busyDelete}
      />
    </>
  );
}