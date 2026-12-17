"use client";

import { useState } from "react";
import { QuickCreateModal } from "@/components/common/QuickCreateModal";
import { Button } from "@/components/ui/Button";
import { userDisplayName, whatsappShareUrl, type IdentityLike } from "@/lib/utils/identity";

export interface InvitationPanelUser extends IdentityLike {
  role?: string;
  invitation_url?: string | null;
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="secondary"
      className="shrink-0"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? "تم النسخ ✓" : label}
    </Button>
  );
}

/**
 * Success panel shown right after creating a user (and reused when an admin
 * re-issues an invitation / password-reset link): the student code the
 * student logs in with, plus the one-time activation link with copy +
 * WhatsApp share, since many users have no email to receive it on.
 */
export function InvitationPanel({
  user,
  invitationUrl,
  title,
  intro,
}: {
  user: InvitationPanelUser;
  /** Overrides user.invitation_url (resend / reset-link responses). */
  invitationUrl?: string | null;
  title?: string;
  intro?: string;
}) {
  const link = invitationUrl ?? user.invitation_url ?? null;
  const name = userDisplayName(user, "");
  const isStudent = user.role === "STUDENT" || !!user.student_code;

  const shareText = [
    name ? `مرحبًا ${name}،` : "مرحبًا،",
    isStudent && user.student_code
      ? `كود الطالب الخاص بك لتسجيل الدخول: ${user.student_code}`
      : null,
    link ? `فعّل حسابك وعيّن كلمة المرور من هذا الرابط: ${link}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/5">
        <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
          {title ?? "تم إنشاء الحساب بنجاح ✓"}
        </p>
        <p className="mt-1 text-xs leading-5 text-emerald-700 dark:text-emerald-300/80">
          {intro ??
            (isStudent
              ? "سلّم الطالب كوده ورابط التفعيل — سيسجّل الدخول بالكود بعد تعيين كلمة المرور."
              : "أرسل رابط التفعيل للمستخدم — سيسجّل الدخول برقم جواله (أو بريده) بعد تعيين كلمة المرور.")}
        </p>
      </div>

      {user.student_code && (
        <div>
          <p className="mb-1.5 text-sm font-medium text-ink">
            كود الطالب <span className="text-xs font-normal text-ink-400">(يُستخدم لتسجيل الدخول)</span>
          </p>
          <div className="flex items-center gap-2">
            <code
              dir="ltr"
              className="min-w-0 flex-1 truncate rounded-lg border border-line bg-paper-muted px-3 py-2 text-start font-mono text-sm font-bold tracking-wide text-ink"
            >
              {user.student_code}
            </code>
            <CopyButton value={user.student_code} label="نسخ الكود" />
          </div>
        </div>
      )}

      {link ? (
        <div>
          <p className="mb-1.5 text-sm font-medium text-ink">
            رابط التفعيل / تعيين كلمة المرور
          </p>
          <div className="flex items-center gap-2">
            <code
              dir="ltr"
              className="min-w-0 flex-1 truncate rounded-lg border border-line bg-paper-muted px-3 py-2 text-start font-mono text-xs text-ink"
            >
              {link}
            </code>
            <CopyButton value={link} label="نسخ الرابط" />
          </div>
          <a
            href={whatsappShareUrl(user.phone, shareText)}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex w-full items-center justify-center rounded-lg bg-[#25D366] px-4 py-2 text-sm font-bold text-white transition-opacity hover:opacity-90"
          >
            إرسال عبر واتساب
          </a>
          <p className="mt-2 text-xs leading-5 text-ink-400">
            {user.phone
              ? "سيفتح واتساب على محادثة رقم جوال المستخدم والرسالة جاهزة للإرسال."
              : "انسخ الرابط وأرسله للمستخدم عبر واتساب، أو اضغط الزر لاختيار جهة الاتصال."}
            {user.email ? " أُرسل الرابط أيضًا إلى بريده الإلكتروني." : ""}
          </p>
        </div>
      ) : (
        <p className="rounded-lg border border-line bg-paper-muted p-3 text-xs leading-5 text-ink-500">
          {user.email
            ? "أُرسل رابط تعيين كلمة المرور إلى البريد الإلكتروني للمستخدم."
            : "لا يوجد رابط تفعيل متاح الآن — يمكنك إعادة إرسال الدعوة من قائمة المستخدمين."}
        </p>
      )}
    </div>
  );
}

/** Modal wrapper for admin actions that return a fresh link
 * (resend invitation / reset-password link) from user lists. */
export function InvitationLinkModal({
  open,
  onClose,
  user,
  invitationUrl,
  title,
  intro,
}: {
  open: boolean;
  onClose: () => void;
  user: InvitationPanelUser;
  invitationUrl?: string | null;
  title: string;
  intro?: string;
}) {
  return (
    <QuickCreateModal open={open} onClose={onClose} title={title}>
      <div className="flex flex-col gap-4">
        <InvitationPanel
          user={user}
          invitationUrl={invitationUrl}
          title={title}
          intro={intro}
        />
        <div className="flex justify-end">
          <Button type="button" onClick={onClose}>
            تم
          </Button>
        </div>
      </div>
    </QuickCreateModal>
  );
}
