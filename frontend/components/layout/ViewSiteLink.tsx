import Link from "next/link";
import { Globe } from "lucide-react";

/** One shared "view the public site" link for every dashboard (platform admin + all roles). */
export function ViewSiteLink({ variant = "pill", onClick }: { variant?: "pill" | "navLight" | "navDark"; onClick?: () => void }) {
  const cls =
    variant === "pill"
      ? "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-line px-3 text-xs font-extrabold text-ink transition-colors hover:bg-paper-muted"
      : variant === "navDark"
        ? "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-white/75 transition-colors hover:bg-white/10 hover:text-white"
        : "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ink transition-colors hover:bg-paper-muted";
  return (
    <Link href="/" target="_blank" rel="noopener noreferrer" onClick={onClick} className={cls} title="فتح الصفحة الرئيسية العامة في تبويب جديد">
      <Globe size={16} aria-hidden="true" className="shrink-0" />
      <span className="truncate font-medium">زيارة الصفحة الرئيسية</span>
    </Link>
  );
}
