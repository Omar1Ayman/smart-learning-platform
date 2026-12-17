import { redirect } from "next/navigation";

/**
 * Public self-signup is closed — there is no free plan and no
 * self-service account creation. The only public entry point is the
 * demo request; the platform owner reviews it and creates the school.
 */
export default function SignupPage() {
  redirect("/request-demo?from=signup");
}
