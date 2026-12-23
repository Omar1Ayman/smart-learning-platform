"use client";

import type { ReactNode } from "react";
import { Search, X } from "./icons";
import { PageShell } from "./PageShell";
import { EmptyStateV3 } from "./EmptyStateV3";
import { CappedOptionsHint } from "./Select";
import { formatNumber } from "@/lib/utils/numbers";

// ============================================================================
// Types
// ============================================================================

export interface ListPageTab {
  key: string;
  label: string;
  count?: number;
}

export interface ListPageFilter {
  key: string;
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
  /** Label for the empty ("all") option. Pass null for filters that
   *  always have a value (e.g. sort order) so no bogus "كل الترتيب"
   *  option is rendered next to the real choices. */
  allLabel?: string | null;
  /** e.g. while its options are still loading. */
  disabled?: boolean;
}

export interface ListPagePagination {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  isLoading?: boolean;
}

interface ListPageProps {
  // Header
  title: string;
  description?: string;
  badge?: ReactNode;
  breadcrumb?: ReactNode;
  actions?: ReactNode;

  // Tabs (optional)
  tabs?: ListPageTab[];
  activeTab?: string;
  onTabChange?: (key: string) => void;

  // Filters (optional)
  searchable?: boolean;
  searchValue?: string;
  searchPlaceholder?: string;
  onSearchChange?: (value: string) => void;
  filters?: ListPageFilter[];
  hasActiveFilter?: boolean;
  onClearFilters?: () => void;

  // Bulk selection bar
  bulkBar?: ReactNode;

  // States
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;

  // Empty state
  isEmpty?: boolean;
  emptyVariant?: "no-data" | "no-results";
  emptyIcon?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;

  // Pagination
  pagination?: ListPagePagination;

  // Content
  children: ReactNode;
}

// ============================================================================
// Component
// ============================================================================

/**
 * Unified ListPage wrapper.
 *
 * يوفّر:
 *   - Header (title + description + actions)
 *   - Tabs (optional)
 *   - Toolbar (search + filters + clear)
 *   - Loading / Error / Empty states
 *   - Pagination
 *
 * صفحة كاملة في ~15 سطر:
 *
 *   <ListPage
 *     title="الطلاب"
 *     description={`${formatNumber(total)} طالب`}
 *     actions={<Button>+ إضافة طالب</Button>}
 *     searchValue={search}
 *     onSearchChange={setSearch}
 *     isLoading={q.isLoading}
 *     isError={q.isError}
 *     onRetry={q.refetch}
 *     isEmpty={items.length === 0}
 *     emptyAction={<Button>+ إضافة طالب</Button>}
 *     pagination={...}
 *   >
 *     {items.map(s => <StudentCard ... />)}
 *   </ListPage>
 */
export function ListPage({
  title,
  description,
  badge,
  breadcrumb,
  actions,
  tabs,
  activeTab,
  onTabChange,
  searchable = true,
  searchValue = "",
  searchPlaceholder = "ابحث...",
  onSearchChange,
  filters = [],
  hasActiveFilter,
  onClearFilters,
  bulkBar,
  isLoading,
  isError,
  errorMessage = "تعذّر تحميل البيانات.",
  onRetry,
  isEmpty,
  emptyVariant,
  emptyIcon,
  emptyTitle,
  emptyDescription,
  emptyAction,
  pagination,
  children,
}: ListPageProps) {
  const hasSearch = searchable && !!onSearchChange;
  const hasFilters = filters.length > 0;
  const showToolbar = hasSearch || hasFilters;
const activeFilterCount =
  (searchValue ? 1 : 0) + filters.filter((f) => f.value).length;
const showClearButton =
  !!onClearFilters && (hasActiveFilter || activeFilterCount > 0);

  // اختيار variant الـ empty تلقائيًا
  const resolvedEmptyVariant: "no-data" | "no-results" =
    emptyVariant ?? (activeFilterCount > 0 ? "no-results" : "no-data");

  // Pagination يظهر فقط لو مش empty
  const visiblePagination = !isEmpty && !isLoading && !isError ? pagination : undefined;

  return (
    <>
      {bulkBar}

      <PageShell
        title={title}
        description={description}
        badge={badge}
        breadcrumb={breadcrumb}
        actions={actions}
        isLoading={isLoading}
        isError={isError}
        errorMessage={errorMessage}
        onRetry={onRetry}
        pagination={visiblePagination}
      >
        {/* ── Tabs ─────────────────────────────────────────── */}
        {tabs && tabs.length > 0 && onTabChange && (
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible" role="tablist" aria-label="تصفية بالحالة">
            {tabs.map((tab) => {
              const isActive = tab.key === activeTab;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onTabChange(tab.key)}
                  aria-pressed={isActive}
                  className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 ${
                    isActive
                      ? "bg-ink text-white dark:bg-accent dark:text-[#111827]"
                      : "bg-paper-muted text-ink hover:bg-paper-elevated"
                  }`}
                >
                  {tab.label}
                  {tab.count !== undefined && (
                    <span
                      className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-paper-elevated text-ink"
                      }`}
                    >
                      {tab.count > 99 ? `${formatNumber(99)}+` : formatNumber(tab.count)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* ── Toolbar: search + filters ────────────────────── */}
        {showToolbar && (
          <div className="flex flex-wrap items-end gap-2">
            {hasSearch && (
              <div className="relative min-w-0 flex-1 basis-full sm:basis-56">
                <Search
                  size={16}
                  className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-ink-400"
                />
                <input
                  type="text"
                  value={searchValue}
                  onChange={(e) => onSearchChange?.(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full rounded-lg border border-line bg-paper-elevated py-2 pe-9 ps-3 text-sm text-ink outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/10"
                />
                {searchValue && (
                  <button
                    type="button"
                    onClick={() => onSearchChange?.("")}
                    className="absolute start-3 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink"
                    aria-label="مسح البحث"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            )}

            {hasFilters &&
              filters.map((filter) => (
                <span key={filter.key} className="flex min-w-0 flex-1 basis-[calc(50%-0.25rem)] flex-col gap-1 sm:flex-none sm:basis-auto">
                <select
                  disabled={filter.disabled}
                  value={filter.value}
                  onChange={(e) => filter.onChange(e.target.value)}
                  className="w-full min-w-0 max-w-full truncate rounded-lg border border-line bg-paper-elevated px-3 py-2 text-sm text-ink outline-none transition-colors focus:border-ink disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:max-w-[220px]"
                  aria-label={filter.label}
                >
                  {filter.allLabel !== null && (
                    <option value="">{filter.allLabel ?? `كل ${filter.label}`}</option>
                  )}
                  {[...new Map(filter.options.map((o) => [o.value, o])).values()].map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <CappedOptionsHint count={filter.options.length} />
                </span>
              ))}

            {showClearButton && (
              <button
                type="button"
                onClick={onClearFilters}
                className="shrink-0 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold text-ink-500 underline-offset-2 transition-colors hover:text-ink hover:underline"
              >
                مسح الكل
              </button>
            )}
          </div>
        )}

        {/* ── Content or Empty ─────────────────────────────── */}
        {isEmpty && !isLoading && !isError ? (
          <EmptyStateV3
            variant={resolvedEmptyVariant}
            icon={emptyIcon}
            title={emptyTitle}
            description={emptyDescription}
            action={emptyAction}
          />
        ) : (
          children
        )}
      </PageShell>
    </>
  );
}