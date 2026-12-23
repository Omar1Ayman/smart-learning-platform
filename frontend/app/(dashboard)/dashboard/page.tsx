"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AdminDashboardView } from "@/components/dashboard/AdminDashboardView";
import { StudentDashboardView } from "@/components/dashboard/StudentDashboardView";
import { TeacherDashboardView } from "@/components/dashboard/TeacherDashboardView";
import { TodaySessionsWidget } from "@/components/dashboard/TodaySessionsWidget";
import { RoleOnboarding } from "@/components/dashboard/RoleOnboarding";
import { ErrorState, Spinner } from "@/components/ui/States";
import { useAuthStore } from "@/lib/auth/store";

export default function DashboardPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const status = useAuthStore((s) => s.status);

  // Parents have their own landing page (/parent). Redirect before
  // rendering any staff/student dashboard — those call endpoints that
  // require different roles and would 403.
  useEffect(() => {
    if (user?.role === "PARENT") router.replace("/parent");
    if (user?.is_platform_admin) router.replace("/platform");
  }, [user?.role, user?.is_platform_admin, router]);

  if (!user) return <Spinner />;
  if (user.role === "PARENT" || user.is_platform_admin) return <Spinner />;
  if (status !== "authenticated") {
    // Meaningful first paint on reload: greeting + skeleton cards while
    // the session refreshes, instead of a bare spinner for 20-40s cold.
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        <div className="school-hero">
          <h1 className="text-2xl font-bold font-display text-white">
            مرحبًا{user.first_name ? `، ${user.first_name}` : ""}
          </h1>
          <p className="mt-1 text-sm text-white/75">جارٍ تجهيز لوحتك…</p>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0,1,2,3].map((i)=>(<div key={i} className="card h-28 animate-pulse bg-ink-100 border-line-strong" />))}
        </div>
        <div className="card h-48 animate-pulse bg-ink-100 border-line-strong" />
      </div>
    );
  }

  const name = user.first_name || undefined;

  // Welcome heading first: onboarding/today cards render after each
  // role view's greeting hero (headerExtras), never above it.
  const headerExtras = (
    <>
      <RoleOnboarding />
      {user.role !== "STUDENT" && <TodaySessionsWidget />}
    </>
  );
  const view =
    user.role === "OWNER" || user.role === "ADMIN" ? (
      <AdminDashboardView name={name} userId={user.id} headerExtras={headerExtras} />
    ) : user.role === "TEACHER" ? (
      <TeacherDashboardView name={name} userId={user.id} headerExtras={headerExtras} />
    ) : user.role === "STUDENT" ? (
      <StudentDashboardView name={name} userId={user.id} headerExtras={headerExtras} />
    ) : (
      <ErrorState message="لا توجد لوحة مخصصة لهذا الدور. تواصل مع إدارة المؤسسة." />
    );

  return <div className="flex flex-col gap-6">{view}</div>;
}