/**
 * Branded first-paint shell. Server-rendered (no hooks) so the very
 * first HTML already shows the school identity, a navy hero and
 * high-contrast skeleton blocks — never a blank beige page with a
 * lone spinner while the session refresh / cold backend wakes up.
 */
export function AppShellSkeleton({
  name,
  message = "جارٍ تجهيز لوحتك…",
  slow = false,
  error = false,
  onRetry,
}: {
  name?: string | null;
  message?: string;
  slow?: boolean;
  error?: boolean;
  onRetry?: () => void;
}) {
  return (
    <div className="min-h-screen bg-paper" aria-busy={!error} role={error ? "alert" : "status"}>
      <div className="flex">
        {/* Sidebar block (desktop) */}
        <aside className="hidden min-h-screen w-64 shrink-0 flex-col gap-3 bg-[#0d263f] p-5 md:flex" aria-hidden="true">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0e7c86] text-xl font-black text-white">م</span>
            <span className="font-display text-base font-bold text-white">منصة التعلم الذكية</span>
          </div>
          {[72, 56, 64, 48, 60, 52].map((w, i) => (
            <div key={i} className="h-9 animate-pulse rounded-xl bg-white/15" style={{ width: `${w}%` }} />
          ))}
        </aside>
        <div className="min-w-0 flex-1">
          {/* Topbar block */}
          <div className="flex h-16 items-center gap-3 border-b border-line-strong bg-paper-elevated px-4 sm:px-6" aria-hidden="true">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0e7c86] font-black text-white md:hidden">م</span>
            <div className="h-4 w-36 animate-pulse rounded bg-ink-200" />
            <div className="ms-auto h-9 w-24 animate-pulse rounded-full bg-ink-200" />
          </div>
          <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 sm:p-6">
            <div className="school-hero">
              <h1 className="font-display text-2xl font-bold text-white">
                مرحبًا{name ? `، ${name}` : ""}
              </h1>
              <p className="mt-1 flex items-center gap-2 text-sm text-white/85">
                {!error && (
                  <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
                )}
                {error
                  ? "الخادم يستغرق وقتًا أطول من المعتاد في الاستيقاظ. جلستك محفوظة — حاول مرة أخرى."
                  : slow
                    ? "الاتصال بطيء قليلًا، ما زلنا نجهّز لوحتك…"
                    : message}
              </p>
              {error && onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="mt-4 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-[#0d263f] shadow hover:bg-white/90"
                >
                  إعادة المحاولة
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="card h-28 animate-pulse border-line-strong bg-ink-100" />
              ))}
            </div>
            <div className="card h-48 animate-pulse border-line-strong bg-ink-100" aria-hidden="true" />
            <div className="grid gap-4 sm:grid-cols-3" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="card h-24 animate-pulse border-line-strong bg-ink-100" />
              ))}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
