"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCard, Globe, GraduationCap, Home, Inbox, Settings } from "lucide-react";
import { useNewDemoRequestsCount } from "./useNewDemoRequests";

const TABS = [
  { href: "/platform", label: "الرئيسية", icon: Home, exact: true },
  { href: "/platform/tenants", label: "المؤسسات", icon: GraduationCap },
  { href: "/platform/demo-requests", label: "الطلبات", icon: Inbox },
  { href: "/platform/billing", label: "الباقات", icon: CreditCard },
  { href: "/platform/settings", label: "الهوية", icon: Settings },
  { href: "/", label: "الموقع", icon: Globe },
];
export function PlatformBottomNav() {
  const pathname = usePathname();
  const newLeads = useNewDemoRequestsCount();
  return (
    <nav aria-label="تنقل إدارة المنصة" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper-elevated/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="mx-auto flex max-w-lg">
        {TABS.map((t) => {
          const active = t.exact ? pathname === t.href : pathname.startsWith(t.href);
          return <li key={t.href} className="flex-1"><Link href={t.href} aria-current={active ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition active:scale-95 ${active ? "text-accent-dark dark:text-accent-light" : "text-ink-500"}`}>
            <span className={`relative grid h-7 w-12 place-items-center rounded-full ${active ? "bg-accent/20" : ""}`}><t.icon size={20} />{t.href === "/platform/demo-requests" && newLeads > 0 && <span aria-label={`${newLeads} طلب جديد`} className="absolute -top-1 end-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-0.5 text-[10px] font-bold text-white">{newLeads > 99 ? "99+" : newLeads}</span>}</span>{t.label}
          </Link></li>;
        })}
      </ul>
    </nav>
  );
}
