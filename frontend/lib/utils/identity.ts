import { initialsFromName } from "./initials";

/**
 * Identity helpers for the email-optional world.
 *
 * A user may have no email at all: students log in with their student_code,
 * staff/parents usually with their mobile number. Everywhere the UI used to
 * print `user.email` as the fallback identity, use these helpers instead so
 * null emails never crash or render as blank/"null".
 */
export interface IdentityLike {
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  phone?: string | null;
  student_code?: string | null;
}

/** Full name, falling back to phone → student code → email → placeholder. */
export function userDisplayName(
  user: IdentityLike | null | undefined,
  fallback = "بدون اسم"
): string {
  if (!user) return fallback;
  const full = [user.first_name, user.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  return full || user.phone || user.student_code || user.email || fallback;
}

/**
 * One-line contact/identity label for lists and cards:
 * mobile first (the primary login for staff/parents), then student code,
 * then email. Returns "—" when the user has none of them.
 */
export function userContactLabel(
  user: IdentityLike | null | undefined
): string {
  if (!user) return "—";
  return user.phone || user.student_code || user.email || "—";
}

/** First letter for avatars, safe when name/email are missing. */
export function userInitial(
  user: IdentityLike | null | undefined
): string {
  const source =
    user?.first_name?.trim() ||
    user?.last_name?.trim() ||
    user?.email?.trim() ||
    user?.phone?.trim() ||
    user?.student_code?.trim() ||
    "";
  return initialsFromName(source).replace("\u200C", "")[0] ?? "؟";
}

/**
 * WhatsApp share URL for an activation/reset link. When we know the
 * recipient's mobile we deep-link straight to their chat; otherwise we open
 * WhatsApp's contact picker with the message prefilled.
 */
export function whatsappShareUrl(
  phone: string | null | undefined,
  text: string
): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  const encoded = encodeURIComponent(text);
  return digits.length >= 7
    ? `https://wa.me/${digits}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}
