import type { CurrentUser, Role } from "@/types";

const RESTRICTED_ROUTES: {
  prefix: string;
  roles?: Role[];
  requiresAuditCapability?: boolean;
}[] = [
  { prefix: "/parent", roles: ["PARENT"] },
  { prefix: "/reports/attendance", roles: ["OWNER", "ADMIN", "TEACHER"] },
  { prefix: "/reports", roles: ["OWNER"] },
  { prefix: "/team", roles: ["OWNER", "ADMIN"] },
  { prefix: "/fees", roles: ["OWNER", "ADMIN"] },
  { prefix: "/messages", roles: ["OWNER", "ADMIN", "TEACHER", "PARENT", "STUDENT"] },
  { prefix: "/gradebook", roles: ["OWNER", "ADMIN", "TEACHER"] },
  { prefix: "/absence-excuses", roles: ["OWNER", "ADMIN", "TEACHER", "PARENT"] },
  { prefix: "/my-attendance", roles: ["STUDENT"] },
  { prefix: "/academic-years", roles: ["OWNER", "ADMIN"] },
  { prefix: "/terms", roles: ["OWNER", "ADMIN"] },
  { prefix: "/stages", roles: ["OWNER", "ADMIN"] },
  { prefix: "/grades", roles: ["OWNER", "ADMIN"] },
  { prefix: "/subjects", roles: ["OWNER", "ADMIN"] },
  { prefix: "/groups", roles: ["OWNER", "ADMIN"] },
  { prefix: "/courses", roles: ["OWNER", "ADMIN"] },
  { prefix: "/students", roles: ["OWNER", "ADMIN"] },
  { prefix: "/teacher-assignments", roles: ["OWNER", "ADMIN"] },
  { prefix: "/promotion", roles: ["OWNER", "ADMIN"] },
  { prefix: "/attendance", roles: ["OWNER", "ADMIN", "TEACHER"] },
  { prefix: "/banks", roles: ["OWNER", "ADMIN", "TEACHER"] },
  { prefix: "/questions", roles: ["OWNER", "ADMIN", "TEACHER"] },
  { prefix: "/settings/tenant", roles: ["OWNER", "ADMIN"] },
  { prefix: "/settings/data", roles: ["OWNER", "ADMIN"] },
  { prefix: "/settings/audit", requiresAuditCapability: true },
];

function matchesRoute(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

const STUDENT_EXACT_ROUTES = new Set([
  "/dashboard",
  "/assessments",
  "/content",
  "/enrollments",
  "/notifications",
  "/timetable",
  "/messages",
  "/fees",
  "/my-attendance",
  "/settings/profile",
  "/settings/security",
  "/settings/sessions",
]);

const TEACHER_ROUTES = [
  "/dashboard",
  "/assessments",
  "/attendance",
  "/banks",
  "/content",
  "/enrollments",
  "/notifications",
  "/questions",
  "/lessons",
  "/timetable",
  "/messages",
  "/gradebook",
  "/absence-excuses",
  "/reports/attendance",
  "/settings/profile",
  "/settings/security",
  "/settings/sessions",
];

const PARENT_ROUTES = [
  "/dashboard",
  "/parent",
  "/timetable",
  "/messages",
  "/absence-excuses",
  "/fees",
  "/notifications",
  "/settings/profile",
  "/settings/security",
  "/settings/sessions",
];

export function canAccessRoute(user: CurrentUser, pathname: string): boolean {
  if (user.role === "STUDENT") {
    return (
      STUDENT_EXACT_ROUTES.has(pathname) ||
      pathname.startsWith("/results/") ||
      pathname.startsWith("/exam/")
    );
  }

  if (user.role === "TEACHER") {
    // Teachers can open one student's page (progress, timeline) but not the school-wide list or import.
    if (/^\/students\/[^/]+$/.test(pathname) && !pathname.endsWith("/import")) return true;
    return TEACHER_ROUTES.some((prefix) => matchesRoute(pathname, prefix));
  }

  if (user.role === "PARENT") {
    return PARENT_ROUTES.some((prefix) => matchesRoute(pathname, prefix));
  }

  const restriction = RESTRICTED_ROUTES
    .filter(({ prefix }) => matchesRoute(pathname, prefix))
    .sort((left, right) => right.prefix.length - left.prefix.length)[0];

  if (!restriction) return true;
  if (restriction.requiresAuditCapability) {
    return user.can_view_audit_log === true;
  }
  return restriction.roles?.includes(user.role) ?? false;
}

export function safeReturnTo(
  value: string | null,
  user: CurrentUser,
): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return null;
  }

  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return null;

    const isPlatformPath =
      url.pathname === "/platform" || url.pathname.startsWith("/platform/");
    if (isPlatformPath !== user.is_platform_admin) return null;
    if (!user.is_platform_admin && !canAccessRoute(user, url.pathname)) return null;

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
