"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { FormErrorSummary } from "@/components/ui/FormErrorSummary";
import { FormFooter } from "@/components/ui/FormFooter";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { InvitationPanel } from "@/components/users/InvitationPanel";
import { listGroups } from "@/lib/api/groups";
import type { TenantUser } from "@/lib/api/users";
import { useUnsavedChangesWarning } from "@/lib/hooks/useUnsavedChangesWarning";
import { userSchema, type UserFormValues } from "@/lib/validation/schemas";
import { extractErrorMessage, extractFieldErrors, toastError } from "@/lib/utils/toast";

type CreatableRole = "ADMIN" | "TEACHER" | "STUDENT" | "PARENT";

const ROLE_LABEL: Record<CreatableRole, string> = {
  ADMIN: "مسؤول",
  TEACHER: "معلّم",
  STUDENT: "طالب",
  PARENT: "ولي أمر",
};

interface UserFormProps {
  /**
   * Create the user and return the created record. When a record comes back
   * the form swaps to a success panel with the student code / activation
   * link (copy + WhatsApp) instead of closing — so callers must NOT close
   * their modal on success, only via onCancel.
   * `extras.group` is the optional class/group chosen for a student; the
   * caller enrolls the new student into it.
   */
  onSubmit: (
    values: UserFormValues,
    extras: { group?: string }
  ) => Promise<TenantUser | void>;
  onCancel?: () => void;
  /** When set, the role field is hidden and locked — used when this form
   * is opened as a nested quick-create (e.g. "+ إضافة معلم" from inside
   * the Teacher Assignment form should always create a TEACHER). */
  fixedRole?: CreatableRole;
  /** Roles offered in the dropdown (e.g. the Team page must not offer
   * STUDENT — students are created from the Students page). */
  allowedRoles?: CreatableRole[];
  defaultRole?: CreatableRole;
  /** Students: show the optional class/group picker (default true). Hide it
   * when the surrounding form already fixes the group (enrollment form). */
  showGroupSelect?: boolean;
  /** Students: preselect this group (e.g. the group filter being viewed). */
  defaultGroupId?: string;
}

/**
 * Identity redesign: email is optional for everyone.
 * - STUDENT: name + class + parent name/phone are the primary fields; the
 *   school hands the student an auto-generated code to log in with, so
 *   email/phone are secondary (collapsed).
 * - TEACHER/ADMIN/PARENT: mobile number is primary (login + WhatsApp
 *   activation link); email optional. One of phone/email is required.
 */
export function UserForm({
  onSubmit,
  onCancel,
  fixedRole,
  allowedRoles,
  defaultRole,
  showGroupSelect = true,
  defaultGroupId,
}: UserFormProps) {
  const [created, setCreated] = useState<TenantUser | null>(null);
  const [serverError, setServerError] = useState("");
  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState,
  } = useForm<UserFormValues>({
    resolver: zodResolver(userSchema),
    mode: "onTouched",
    defaultValues: { role: fixedRole ?? defaultRole, group: defaultGroupId ?? "" },
  });
  const { errors, isSubmitting, dirtyFields, isSubmitted } = formState;
  const selectedRole = useWatch({ control, name: "role" });
  const effectiveRole = fixedRole ?? selectedRole;
  const isStudent = effectiveRole === "STUDENT";

  useUnsavedChangesWarning(!created && Object.keys(dirtyFields).length > 0);

  const groups = useQuery({
    queryKey: ["groups"],
    queryFn: () => listGroups({ page_size: 200 }),
    enabled: isStudent && showGroupSelect,
  });

  const errorMessages = Object.entries(errors)
    .map(([field, err]) => {
      const label =
        {
          first_name: "الاسم الأول",
          last_name: "اسم العائلة",
          email: "البريد الإلكتروني",
          phone: "رقم الجوال",
          role: "الدور",
          group: "المجموعة",
          parent_name: "اسم ولي الأمر",
          parent_email: "بريد ولي الأمر",
          parent_phone: "جوال ولي الأمر",
        }[field] ?? field;
      return err?.message ? `${label}: ${err.message}` : null;
    })
    .filter(Boolean) as string[];

  const roleOptions = (allowedRoles ?? (Object.keys(ROLE_LABEL) as CreatableRole[])).map(
    (value) => ({ value, label: ROLE_LABEL[value] })
  );

  async function submit(values: UserFormValues) {
    const { group, ...rest } = values;
    const payload: UserFormValues = {
      ...rest,
      // Empty strings mean "not provided" — never send them, the backend
      // treats a present-but-blank email/phone as invalid.
      email: values.email?.trim() || undefined,
      phone: values.phone?.trim() || undefined,
    };
    if (values.role !== "STUDENT") {
      // Parent-contact fields only make sense for a student.
      delete payload.parent_name;
      delete payload.parent_email;
      delete payload.parent_phone;
    } else {
      payload.parent_name = values.parent_name || undefined;
      payload.parent_email = values.parent_email || undefined;
      payload.parent_phone = values.parent_phone || undefined;
    }
    setServerError("");
    try {
      const result = await onSubmit(payload, { group: group || undefined });
      if (result) setCreated(result);
    } catch (err) {
      // Duplicate student / validation: never silent — inline in the
      // dialog, per-field where the API names the field, plus a toast.
      const fieldErrors = extractFieldErrors(err);
      for (const [field, message] of Object.entries(fieldErrors)) {
        setError(field as keyof UserFormValues, { type: "server", message });
      }
      const message = extractErrorMessage(
        err,
        "تعذّر إنشاء الحساب. تحقق من البيانات وحاول مرة أخرى."
      );
      setServerError(message);
      toastError(err, message);
    }
  }

  if (created) {
    return (
      <div className="flex flex-col gap-4">
        <InvitationPanel user={created} />
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              reset({ role: fixedRole ?? defaultRole, group: defaultGroupId ?? "" });
              setCreated(null);
            }}
          >
            إضافة آخر
          </Button>
          {onCancel && (
            <Button type="button" onClick={onCancel}>
              تم
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
      <FormErrorSummary messages={[...(serverError ? [serverError] : []), ...(isSubmitted ? errorMessages : [])]} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="الاسم الأول"
          required
          autoComplete="given-name"
          error={errors.first_name?.message}
          {...register("first_name")}
        />
        <Input
          label="اسم العائلة (اختياري)"
          autoComplete="family-name"
          error={errors.last_name?.message}
          {...register("last_name")}
        />
      </div>

      {!fixedRole && (
        <Select
          label="الدور"
          required
          placeholder="اختر دورًا"
          options={roleOptions}
          error={errors.role?.message}
          {...register("role")}
        />
      )}
      {fixedRole && <input type="hidden" value={fixedRole} {...register("role")} />}

      {isStudent ? (
        <>
          {showGroupSelect && (
            <Select
              label="المجموعة / الفصل (اختياري)"
              disabled={groups.isLoading || groups.isError}
              hint={
                groups.isLoading
                  ? "جارٍ تحميل المجموعات…"
                  : groups.isError
                    ? "تعذّر تحميل المجموعات — يمكنك إنشاء الطالب وتسجيله في مجموعة لاحقًا"
                    : "سيُسجَّل الطالب في هذه المجموعة مباشرة بعد إنشائه"
              }
              options={[
                {
                  value: "",
                  label: groups.isLoading
                    ? "جارٍ تحميل المجموعات…"
                    : "بدون مجموعة — يُسجَّل لاحقًا",
                },
                ...(groups.data?.results ?? []).map((g) => ({
                  value: g.id,
                  label: g.name,
                })),
              ]}
              error={errors.group?.message}
              {...register("group")}
            />
          )}

          <fieldset className="rounded-lg border border-line p-3">
            <legend className="px-1 text-xs font-medium text-ink-500">
              بيانات ولي الأمر (لإشعارات الغياب والمتابعة)
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="اسم ولي الأمر" error={errors.parent_name?.message} {...register("parent_name")} />
              <Input
                label="رقم جوال ولي الأمر"
                type="tel"
                dir="ltr"
                autoComplete="tel"
                placeholder="+20 1xxxxxxxxx"
                error={errors.parent_phone?.message}
                {...register("parent_phone")}
              />
            </div>
            <p className="mt-2 text-xs text-ink-400">
              هذه بيانات تواصل فقط؛ لإعطاء ولي الأمر حسابًا لمتابعة ابنه، أضفه من
              قسم «أولياء الأمور» في صفحة الطالب بعد إنشائه.
            </p>
          </fieldset>

          <details className="rounded-lg border border-line p-3">
            <summary className="cursor-pointer text-sm font-medium text-ink-600">
              بيانات إضافية للطالب (اختياري)
            </summary>
            <div className="mt-3 flex flex-col gap-3">
              <Input
                label="رقم جوال الطالب (اختياري)"
                type="tel"
                dir="ltr"
                placeholder="+20 1xxxxxxxxx"
                hint="إن أُدخل، يمكن للطالب تسجيل الدخول به أيضًا"
                error={errors.phone?.message}
                {...register("phone")}
              />
              <Input
                label="البريد الإلكتروني للطالب (اختياري)"
                type="email"
                autoComplete="email"
                error={errors.email?.message}
                {...register("email")}
              />
              <Input
                label="بريد ولي الأمر (اختياري)"
                type="email"
                error={errors.parent_email?.message}
                {...register("parent_email")}
              />
            </div>
          </details>

          <p className="text-xs leading-5 text-ink-500">
            لا يحتاج الطالب إلى بريد إلكتروني: سيُنشأ له كود طالب تلقائيًا
            ورابط تفعيل لتعيين كلمة المرور، تعرضهما لك الشاشة التالية لترسلهما
            له أو لولي أمره عبر واتساب.
          </p>
        </>
      ) : (
        <>
          <Input
            label="رقم الجوال"
            type="tel"
            dir="ltr"
            autoComplete="tel"
            placeholder="+20 1xxxxxxxxx"
            hint="يُستخدم لتسجيل الدخول، وسنرسل رابط التفعيل عبر واتساب"
            error={errors.phone?.message}
            {...register("phone")}
          />
          <Input
            label="البريد الإلكتروني (اختياري)"
            type="email"
            autoComplete="email"
            hint="إن أُدخل، يمكن تسجيل الدخول به أيضًا ويصله رابط التفعيل بالبريد"
            error={errors.email?.message}
            {...register("email")}
          />
          <p className="text-xs leading-5 text-ink-500">
            يكفي رقم الجوال أو البريد الإلكتروني — أحدهما مطلوب. بعد الإنشاء
            سيظهر لك رابط آمن لتعيين كلمة المرور لترسله للمستخدم؛ لن تحتاج إلى
            إنشاء كلمة مرور أو مشاركتها معه.
          </p>
        </>
      )}

      <FormFooter
        isSubmitting={isSubmitting}
        submitLabel={fixedRole ? `إضافة ${ROLE_LABEL[fixedRole]}` : "إضافة العضو"}
        onCancel={onCancel}
      />
    </form>
  );
}
