"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Calendar, ClipboardList, Globe, Home, Mail, Target, Users } from "lucide-react";
import type { ReactNode } from "react";
import { useAuthStore } from "@/lib/auth/store";
import type { Role } from "@/types";

interface Tab {
  href: string;
  label: string;
  icon: ReactNode;
}

const sz = 20;
const TABS: Record<Role, Tab[]> = {
  OWNER: [
    { href: "/dashboard", label: "الرئيسية", icon: <Home size={sz} /> },
    { href: "/students", label: "الطلاب", icon: <Users size={sz} /> },
    { href: "/attendance", label: "الحضور", icon: <Target size={sz} /> },
    { href: "/timetable", label: "الجدول", icon: <Calendar size={sz} /> },
    { href: "/notifications", label: "الإشعارات", icon: <Bell size={sz} /> },
  ],
  ADMIN: [
    { href: "/dashboard", label: "الرئيسية", icon: <Home size={sz} /> },
    { href: "/students", label: "الطلاب", icon: <Users size={sz} /> },
    { href: "/attendance", label: "الحضور", icon: <Target size={sz} /> },
    { href: "/timetable", label: "الجدول", icon: <Calendar size={sz} /> },
    { href: "/notifications", label: "الإشعارات", icon: <Bell size={sz} /> },
  ],
  TEACHER: [
    { href: "/dashboard", label: "الرئيسية", icon: <Home size={sz} /> },
    { href: "/attendance", label: "الحضور", icon: <Target size={sz} /> },
    { href: "/timetable", label: "الجدول", icon: <Calendar size={sz} /> },
    { href: "/messages", label: "الرسائل", icon: <Mail size={sz} /> },
    { href: "/notifications", label: "الإشعارات", icon: <Bell size={sz} /> },
  ],
  STUDENT: [
    { href: "/dashboard", label: "الرئيسية", icon: <Home size={sz} /> },
    { href: "/assessments", label: "الامتحانات", icon: <ClipboardList size={sz} /> },
    { href: "/timetable", label: "الجدول", icon: <Calendar size={sz} /> },
    { href: "/messages", label: "الرسائل", icon: <Mail size={sz} /> },
    { href: "/notifications", label: "الإشعارات", icon: <Bell size={sz} /> },
  ],
  PARENT: [
    { href: "/parent", label: "أبنائي", icon: <Users size={sz} /> },
    { href: "/timetable", label: "الجدول", icon: <Calendar size={sz} /> },
    { href: "/messages", label: "الرسائل", icon: <Mail size={sz} /> },
    { href: "/fees", label: "الرسوم", icon: <ClipboardList size={sz} /> },
    { href: "/notifications", label: "الإشعارات", icon: <Bell size={sz} /> },
  ],
};

/** Phone-only tab bar: the 5 places each role uses most, one thumb tap away. */
export function BottomNav() {
  const pathname = usePathname();
  const role = useAuthStore((s) => s.user?.role);
  if (!role) return null;
  return (
    <nav
      aria-label="التنقل السريع"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper-elevated/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="mx-auto flex max-w-lg items-stretch justify-around">
        {[...TABS[role], { href: "/", label: "الموقع", icon: <Globe size={sz} /> }].map((t) => {
          const active = pathname === t.href || pathname.startsWith(t.href + "/");
          return (
            <li key={t.href} className="flex-1">
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  active ? "text-brand-violet dark:text-cyan-300" : "text-ink-500"
                }`}
              >
                <span
                  className={`grid h-7 w-12 place-items-center rounded-full transition-colors ${
                    active ? "bg-brand-violet/15" : ""
                  }`}
                >
                  {t.icon}
                </span>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
