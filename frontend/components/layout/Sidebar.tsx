"use client";
import { ViewSiteLink } from "./ViewSiteLink";
import { formatYear } from "@/lib/utils/numbers";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthStore } from "@/lib/auth/store";
import type { Role } from "@/types";
import { useSetupStatus } from "@/lib/hooks/useSetupStatus";
import {
  Award, Bell, Book, BarChart, Calendar, Mail, ClipboardList, FileText,
  GraduationCap, Home, Link as LinkIcon, Settings, Shield, Target,
  Upload, User, Users,
} from "@/components/ui/icons";

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

interface NavGroup {
  label?: string;
  items: NavItem[];
}

function createAdminNavigation(canViewReports: boolean): NavGroup[] {
  return [
    { items: [{ href: "/dashboard", label: "الرئيسية", icon: <Home size={16} /> }] },
    {
      label: "التعليم والتقييم",
      items: [
        { href: "/assessments", label: "الامتحانات", icon: <ClipboardList size={16} /> },
        { href: "/banks", label: "بنك الأسئلة", icon: <FileText size={16} /> },
        { href: "/content", label: "المكتبة التعليمية", icon: <Book size={16} /> },
        { href: "/homework", label: "الواجبات المنزلية", icon: <ClipboardList size={16} /> },
        { href: "/ai-assistant", label: "مساعد المعلم الذكي", icon: <Target size={16} /> },
      ],
    },
    {
      label: "الهيكل الدراسي",
      items: [
        { href: "/academic-years", label: "السنوات الدراسية", icon: <Award size={16} /> },
        { href: "/terms", label: "الفصول الدراسية", icon: <Calendar size={16} /> },
        { href: "/stages", label: "المراحل", icon: <GraduationCap size={16} /> },
        { href: "/grades", label: "الصفوف", icon: <GraduationCap size={16} /> },
        { href: "/subjects", label: "المواد", icon: <Book size={16} /> },
        { href: "/groups", label: "المجموعات", icon: <Users size={16} /> },
        { href: "/courses", label: "المقررات", icon: <Book size={16} /> },
      ],
    },
    {
      label: "إدارة المستخدمين",
      items: [
        { href: "/team", label: "الفريق", icon: <Users size={16} /> },
        { href: "/students", label: "الطلاب", icon: <User size={16} /> },
        { href: "/teacher-assignments", label: "تكليفات المعلمين", icon: <LinkIcon size={16} /> },
        { href: "/enrollments", label: "التسجيلات", icon: <ClipboardList size={16} /> },
        { href: "/promotion", label: "ترقية الطلاب", icon: <Upload size={16} /> },
        { href: "/admissions", label: "طلبات الالتحاق", icon: <FileText size={16} /> },
      ],
    },
    {
      label: "المتابعة",
      items: [
        { href: "/attendance", label: "الحضور والغياب", icon: <Target size={16} /> },
        { href: "/timetable", label: "جدول الحصص", icon: <Calendar size={16} /> },
        { href: "/fees", label: "الرسوم الدراسية", icon: <Award size={16} /> },
        ...(canViewReports ? [{ href: "/reports", label: "التقارير", icon: <BarChart size={16} /> }] : []),
        { href: "/reports/attendance", label: "تقرير الحضور", icon: <Target size={16} /> },
        { href: "/messages", label: "الرسائل والإعلانات", icon: <Mail size={16} /> },
        { href: "/absence-excuses", label: "أعذار الغياب", icon: <FileText size={16} /> },
        { href: "/gradebook", label: "سجل الدرجات", icon: <ClipboardList size={16} /> },
        { href: "/notifications", label: "الإشعارات", icon: <Bell size={16} /> },
      ],
    },
    {
      label: "إعدادات النظام",
      items: [
        { href: "/settings/tenant", label: "إعدادات المؤسسة", icon: <Settings size={16} /> },
        { href: "/settings/data", label: "إدارة البيانات", icon: <Upload size={16} /> },
        { href: "/settings/audit", label: "سجل الأحداث", icon: <FileText size={16} /> },
        { href: "/subscription", label: "الاشتراك والباقة", icon: <Award size={16} /> },
        { href: "/settings/profile", label: "الملف الشخصي", icon: <User size={16} /> },
        { href: "/settings/security", label: "الأمان", icon: <Shield size={16} /> },
        { href: "/settings/sessions", label: "الجلسات", icon: <Settings size={16} /> },
      ],
    },
  ];
}

const NAV_BY_ROLE: Record<Role, NavGroup[]> = {
  OWNER: createAdminNavigation(true),
  ADMIN: createAdminNavigation(false),

  TEACHER: [
    { items: [{ href: "/dashboard", label: "الرئيسية", icon: <Home size={16} /> }] },
    {
      label: "التدريس والتقييم",
      items: [
        { href: "/assessments", label: "الامتحانات", icon: <ClipboardList size={16} /> },
        { href: "/attendance", label: "الحضور والغياب", icon: <Target size={16} /> },
        { href: "/timetable", label: "جدول الحصص", icon: <Calendar size={16} /> },
        { href: "/messages", label: "الرسائل والإعلانات", icon: <Mail size={16} /> },
        { href: "/gradebook", label: "سجل الدرجات", icon: <ClipboardList size={16} /> },
        { href: "/absence-excuses", label: "أعذار الغياب", icon: <FileText size={16} /> },
        { href: "/reports/attendance", label: "تقرير الحضور", icon: <Target size={16} /> },
        { href: "/banks", label: "بنك الأسئلة", icon: <FileText size={16} /> },
        { href: "/content", label: "المكتبة التعليمية", icon: <Book size={16} /> },
        { href: "/homework", label: "الواجبات المنزلية", icon: <ClipboardList size={16} /> },
        { href: "/ai-assistant", label: "مساعد المعلم الذكي", icon: <Target size={16} /> },
      ],
    },
    { label: "متابعة الطلاب", items: [{ href: "/enrollments", label: "قائمة الطلاب", icon: <Users size={16} /> }] },
    {
      label: "النظام",
      items: [{ href: "/notifications", label: "الإشعارات", icon: <Bell size={16} /> }],
    },
    {
      label: "إعدادات الحساب",
      items: [
        { href: "/settings/profile", label: "الملف الشخصي", icon: <User size={16} /> },
        { href: "/settings/security", label: "الأمان", icon: <Shield size={16} /> },
        { href: "/settings/sessions", label: "الجلسات", icon: <Settings size={16} /> },
      ],
    },
  ],

  STUDENT: [
    { items: [{ href: "/dashboard", label: "الرئيسية", icon: <Home size={16} /> }] },
    {
      label: "دراستي",
      items: [
        { href: "/assessments", label: "الامتحانات", icon: <ClipboardList size={16} /> },
        { href: "/homework", label: "واجباتي", icon: <ClipboardList size={16} /> },
        { href: "/content", label: "المكتبة التعليمية", icon: <Book size={16} /> },
        { href: "/enrollments", label: "تسجيلي الدراسي", icon: <User size={16} /> },
        { href: "/timetable", label: "جدول الحصص", icon: <Calendar size={16} /> },
        { href: "/my-attendance", label: "حضوري وغيابي", icon: <Target size={16} /> },
        { href: "/fees", label: "رسومي", icon: <Award size={16} /> },
        { href: "/messages", label: "الرسائل والإعلانات", icon: <Mail size={16} /> },
      ],
    },
    {
      label: "النظام",
      items: [{ href: "/notifications", label: "الإشعارات", icon: <Bell size={16} /> }],
    },
    {
      label: "إعدادات الحساب",
      items: [
        { href: "/settings/profile", label: "الملف الشخصي", icon: <User size={16} /> },
        { href: "/settings/security", label: "الأمان", icon: <Shield size={16} /> },
        { href: "/settings/sessions", label: "الجلسات", icon: <Settings size={16} /> },
      ],
    },
  ],

  PARENT: [
    { items: [{ href: "/parent", label: "أبنائي", icon: <Users size={16} /> }] },
    { items: [{ href: "/timetable", label: "جدول الحصص", icon: <Calendar size={16} /> }, { href: "/messages", label: "الرسائل والإعلانات", icon: <Mail size={16} /> }, { href: "/absence-excuses", label: "أعذار الغياب", icon: <FileText size={16} /> }, { href: "/homework", label: "الواجبات", icon: <ClipboardList size={16} /> }, { href: "/fees", label: "الرسوم", icon: <Award size={16} /> }] },
    { items: [{ href: "/notifications", label: "الإشعارات", icon: <Bell size={16} /> }] },
    {
      label: "إعدادات الحساب",
      items: [
        { href: "/settings/profile", label: "الملف الشخصي", icon: <User size={16} /> },
        { href: "/settings/security", label: "الأمان", icon: <Shield size={16} /> },
        { href: "/settings/sessions", label: "الجلسات", icon: <Settings size={16} /> },
      ],
    },
  ],
};

export function Sidebar() {
  const pathname = usePathname();
  const role = useAuthStore((s) => s.user?.role) ?? "STUDENT";
  const tenant = useAuthStore((s) => s.user?.tenant);
  const tenantName = tenant?.name;
  const groups = NAV_BY_ROLE[role];
  const { data: setup } = useSetupStatus();

  const STEP_BY_HREF: Record<string, string> = {
    "/grades": "grade",
    "/groups": "group",
    "/courses": "course",
    "/team": "teacher",
    "/teacher-assignments": "teacher_assignment",
    "/enrollments": "enrollment",
    "/terms": "term",
  };

  function isBlocked(href: string): boolean {
    if (!setup) return false;
    const key = STEP_BY_HREF[href];
    if (!key) return false;
    const step = setup.steps.find((s) => s.key === key);
    return !!step?.blocked_by;
  }

  return (
    <aside className="sticky top-0 flex h-full max-h-dvh min-h-0 w-64 shrink-0 flex-col overflow-hidden text-[rgb(var(--c-side-text))]" style={{background:"linear-gradient(180deg,#11184d 0%,#172554 55%,#2e1065 100%)"}}>
      <div className="shrink-0 px-5 py-5 border-b border-white/10">
        <div className="flex items-center gap-3">
          {tenant?.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={tenant.logo_url} alt="" className="h-10 w-10 shrink-0 rounded-xl object-contain" />
          ) : (
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white shadow-md" style={{ background: tenant ? tenant.primary_color : "#2563EB" }} aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 9l10-5 10 5-10 5-10-5z" />
              <path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5" />
              <path d="M22 9v6" />
            </svg>
          </span>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-white truncate font-display">
              {tenantName || "منصة التعلم الذكية"}
            </p>
            <p className="truncate text-[11px] text-white/60">منصة التعلم الذكية</p>
          </div>
        </div>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 pb-10 [scrollbar-gutter:stable]">
        {groups.map((group, gi) => (
          <div key={gi} className={gi > 0 ? "mt-5" : ""}>
            {group.label && (
              <p className="mb-1.5 px-3 text-[11px] font-bold tracking-wide text-white/50">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active =
                  pathname === item.href || pathname.startsWith(item.href + "/");
                const blocked = isBlocked(item.href) && !active;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors ${
                      active
                        ? "bg-gradient-to-l from-blue-600 to-violet-600 font-bold text-white shadow-[0_12px_25px_-12px_rgba(124,58,237,.9)]"
                        : "text-white/75 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span className={`shrink-0 ${active ? "text-current" : "text-white/55"}`}>
                      {item.icon}
                    </span>
                    <span className="flex-1 font-medium truncate">{item.label}</span>
                    {blocked && (
                      <span className="text-xs opacity-60" title="أكمل الخطوات السابقة أولًا">
                                              </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="relative z-10 shrink-0 border-t border-white/10 bg-[#1b1450] px-4 py-3">
        <ViewSiteLink variant="navDark" />
        <p className="text-[10px] text-white/45">
          © {formatYear(new Date().getFullYear())}{" "}منصة التعلم الذكية
        </p>
      </div>
    </aside>
  );
}