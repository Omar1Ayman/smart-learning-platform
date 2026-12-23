"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Palette, Settings, UserRound } from "lucide-react";
import { useAuthStore } from "@/lib/auth/store";
import { userContactLabel } from "@/lib/utils/identity";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { useNewDemoRequestsCount } from "./useNewDemoRequests";
import { ViewSiteLink } from "@/components/layout/ViewSiteLink";

const PAGE_LABELS = [
  { href: "/platform/tenants", label: "المؤسسات" },
  { href: "/platform/billing", label: "الباقات والأسعار" },
  { href: "/platform/demo-requests", label: "طلبات العرض" },
  { href: "/platform/users", label: "المستخدمون" },
  { href: "/platform/audit", label: "السجلات" },
  { href: "/platform/profile", label: "الملف الشخصي" },
  { href: "/platform/settings", label: "هوية المنصة وإعدادات صاحب المنصة" },
];

export function PlatformTopbar() {
  const pathname = usePathname();
  const user = useAuthStore((state) => state.user);
  const newLeads = useNewDemoRequestsCount();
  const currentPage =
    PAGE_LABELS.find(
      (item) => pathname === item.href || pathname.startsWith(item.href + "/"),
    )?.label ?? "لوحة إدارة المنصة";

  return (
    <header className="sticky top-0 z-30 hidden items-center justify-between border-b border-line bg-paper-elevated/95 px-6 py-3 backdrop-blur md:flex">
      <div>
        <p className="text-sm font-bold text-ink">{currentPage}</p>
        <p className="text-xs text-ink-400">إدارة وتشغيل المنصة</p>
      </div>
      <div className="flex items-center gap-2">
        {newLeads > 0 && (
          <Link
            href="/platform/demo-requests"
            className="inline-flex items-center gap-1.5 rounded-full bg-danger/10 px-3 py-1.5 text-xs font-bold text-danger transition-colors hover:bg-danger/15"
          >
            {newLeads} طلب عرض جديد بانتظار المراجعة
          </Link>
        )}
        <span className="max-w-56 truncate px-2 text-xs text-ink-500">
          {user ? userContactLabel(user) : ""}
        </span>
        <Link
          href="/platform/profile"
          aria-label="الملف الشخصي"
          title="الملف الشخصي"
          className="grid h-9 w-9 place-items-center rounded-lg text-ink-400 hover:bg-paper-muted hover:text-ink"
        >
          <UserRound size={18} />
        </Link>
        <ViewSiteLink />
        <Link href="/platform/settings#white-label" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-gradient-to-l from-blue-600 to-violet-600 px-3 text-xs font-extrabold text-white shadow-sm"><Palette size={16}/> هوية المنصة والرئيسية</Link>
        <Link href="/platform/settings" aria-label="إعدادات حساب صاحب المنصة" title="إعدادات حساب صاحب المنصة" className="grid h-9 w-9 place-items-center rounded-lg text-ink-400 hover:bg-paper-muted hover:text-ink"><Settings size={18}/></Link>
        <ThemeToggle />

      </div>
    </header>
  );
}
