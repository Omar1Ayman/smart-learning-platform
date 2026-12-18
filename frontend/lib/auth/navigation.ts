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
  { prefix: "/subscription", roles: ["OWNER", "ADMIN"] },
  { prefix: "/fees", roles: ["OWNER", "ADMIN"] },
  { prefix: "/admissions", roles: ["OWNER", "ADMIN"] },
  { prefix: "/ai-assistant", roles: ["OWNER", "ADMIN", "TEACHER"] },
  { prefix: "/homework", roles: ["OWNER", "ADMIN", "TEACHER", "PARENT", "STUDENT"] },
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
  "/homework",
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
  "/homework",
  "/ai-assistant",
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
  "/homework",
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
      pathname.startsWith("/exam/") ||
      // Lessons and a single course's chapter/lesson list are read-only
      // for students; the course list/import stay admin-only.
      /^\/lessons\/[^/]+$/.test(pathname) ||
      (/^\/courses\/[^/]+$/.test(pathname) && pathname !== "/courses/import")
    );
  }

  if (user.role === "TEACHER") {
    // Teachers can open one student's page (progress, timeline) but not the school-wide list or import.
    if (/^\/students\/[^/]+$/.test(pathname) && !pathname.endsWith("/import")) return true;
    // A single course page (chapters/lessons) is read-only for teachers;
    // the course list/import stay admin-only. This also makes the lesson
    // page's back link to its course work for teachers.
    if (/^\/courses\/[^/]+$/.test(pathname) && pathname !== "/courses/import") return true;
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
