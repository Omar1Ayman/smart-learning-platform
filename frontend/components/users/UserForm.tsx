"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { FormErrorSummary } from "@/components/ui/FormErrorSummary";
import { FormFooter } from "@/components/ui/FormFooter";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { useUnsavedChangesWarning } from "@/lib/hooks/useUnsavedChangesWarning";
import { userSchema, type UserFormValues } from "@/lib/validation/schemas";

type CreatableRole = "ADMIN" | "TEACHER" | "STUDENT" | "PARENT";

const ROLE_LABEL: Record<CreatableRole, string> = {
  ADMIN: "مسؤول",
  TEACHER: "معلّم",
  STUDENT: "طالب",
  PARENT: "ولي أمر",
};

interface UserFormProps {
  onSubmit: (values: UserFormValues) => Promise<void>;
  onCancel?: () => void;
  /** When set, the role field is hidden and locked — used when this form
   * is opened as a nested quick-create (e.g. "+ إضافة معلم" from inside
   * the Teacher Assignment form should always create a TEACHER). */
  fixedRole?: CreatableRole;
  /** Roles offered in the dropdown (e.g. the Team page must not offer
   * STUDENT — students are created from the Students page). */
  allowedRoles?: CreatableRole[];
  defaultRole?: CreatableRole;
}

export function UserForm({ onSubmit, onCancel, fixedRole, allowedRoles, defaultRole }: UserFormProps) {
  const {
    register,
    handleSubmit,
    control,
    formState,
  } = useForm<UserFormValues>({
    resolver: zodResolver(userSchema),
    mode: "onTouched",
    defaultValues: { role: fixedRole ?? defaultRole },
  });
  const { errors, isSubmitting, dirtyFields, isSubmitted } = formState;
  const selectedRole = useWatch({ control, name: "role" });
  const effectiveRole = fixedRole ?? selectedRole;
  const isStudent = effectiveRole === "STUDENT";

  useUnsavedChangesWarning(Object.keys(dirtyFields).length > 0);

  const errorMessages = Object.entries(errors)
    .map(([field, err]) => {
      const label =
        {
          first_name: "الاسم الأول",
          last_name: "اسم العائلة",
          email: "البريد الإلكتروني",
          role: "الدور",
          parent_name: "اسم ولي الأمر",
          parent_email: "بريد ولي الأمر",
          parent_phone: "هاتف ولي الأمر",
        }[field] ?? field;
      return err?.message ? `${label}: ${err.message}` : null;
    })
    .filter(Boolean) as string[];

  const roleOptions = (allowedRoles ?? (Object.keys(ROLE_LABEL) as CreatableRole[])).map(
    (value) => ({ value, label: ROLE_LABEL[value] })
  );

  async function submit(values: UserFormValues) {
    // Parent-contact fields only make sense for a student; never send them
    // for staff/parent accounts (the API rejects them there too).
    if (values.role !== "STUDENT") {
      const { parent_name, parent_email, parent_phone, ...rest } = values;
      void parent_name; void parent_email; void parent_phone;
      await onSubmit(rest);
      return;
    }
    await onSubmit({
      ...values,
      parent_name: values.parent_name || undefined,
      parent_email: values.parent_email || undefined,
      parent_phone: values.parent_phone || undefined,
    });
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
      <FormErrorSummary messages={isSubmitted ? errorMessages : []} />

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

      <Input
        label="البريد الإلكتروني"
        type="email"
        autoComplete="email"
        hint="سيُستخدم لتسجيل الدخول — لا يمكن تغييره لاحقًا"
        required
        error={errors.email?.message}
        {...register("email")}
      />

      <p className="text-xs leading-5 text-ink-500">
        سنرسل إلى هذا البريد رابطًا آمنًا لتعيين كلمة المرور. لن تحتاج إلى إنشاء
        كلمة مرور أو مشاركتها مع المستخدم.
      </p>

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

      {isStudent && (
        <fieldset className="rounded-lg border border-line p-3">
          <legend className="px-1 text-xs font-medium text-ink-500">
            بيانات ولي الأمر (اختياري — لإشعارات الغياب والمتابعة)
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="اسم ولي الأمر" error={errors.parent_name?.message} {...register("parent_name")} />
            <Input label="هاتف ولي الأمر" type="tel" dir="ltr" error={errors.parent_phone?.message} {...register("parent_phone")} />
          </div>
          <div className="mt-3">
            <Input label="بريد ولي الأمر" type="email" error={errors.parent_email?.message} {...register("parent_email")} />
          </div>
          <p className="mt-2 text-xs text-ink-400">
            هذه بيانات تواصل فقط؛ لإعطاء ولي الأمر حسابًا لمتابعة ابنه، أضفه من
            قسم «أولياء الأمور» في صفحة الطالب بعد إنشائه.
          </p>
        </fieldset>
      )}

      <FormFooter
        isSubmitting={isSubmitting}
        submitLabel={fixedRole ? `إضافة ${ROLE_LABEL[fixedRole]}` : "إضافة العضو"}
        onCancel={onCancel}
      />
    </form>
  );
}
