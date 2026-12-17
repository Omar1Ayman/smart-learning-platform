"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { FormErrorSummary } from "@/components/ui/FormErrorSummary";
import { FormFooter } from "@/components/ui/FormFooter";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { listGrades } from "@/lib/api/grades";
import { listSubjects } from "@/lib/api/subjects";
import { useUnsavedChangesWarning } from "@/lib/hooks/useUnsavedChangesWarning";
import {
  questionBankSchema,
  type QuestionBankFormValues,
} from "@/lib/validation/schemas";

interface QuestionBankFormProps {
  onSubmit: (values: QuestionBankFormValues) => Promise<void>;
  onCancel?: () => void;
  initialValues?: Partial<QuestionBankFormValues>;
}

export function QuestionBankForm({
  onSubmit,
  onCancel,
  initialValues,
}: QuestionBankFormProps) {
  const subjects = useQuery({ queryKey: ["subjects", "all"], queryFn: () => listSubjects({ page_size: 200 }) });
  const grades = useQuery({ queryKey: ["grades", "all"], queryFn: () => listGrades({ page_size: 200 }) });
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting, dirtyFields, isSubmitted },
  } = useForm<QuestionBankFormValues>({
    resolver: zodResolver(questionBankSchema),
    mode: "onTouched",
    defaultValues: { ...initialValues },
  });

  useUnsavedChangesWarning(Object.keys(dirtyFields).length > 0);
  const isEdit = !!initialValues;

  const errorMessages = Object.entries(errors)
    .map(([field, err]) => {
      const label = { name: "الاسم", description: "الوصف" }[field] ?? field;
      return err?.message ? `${label}: ${err.message}` : null;
    })
    .filter(Boolean) as string[];

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-4"
      noValidate
    >
      <FormErrorSummary messages={isSubmitted ? errorMessages : []} />

      <Input
        label="اسم البنك"
        hint="مثال: بنك أسئلة الرياضيات — الأول الثانوي"
        required
        error={errors.name?.message}
        {...register("name")}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Controller name="subject" control={control} render={({ field }) => (
          <Select label="المادة (اختياري)" value={field.value ?? ""}
            onChange={(e) => field.onChange(e.target.value || undefined)}
            options={[{ value: "", label: "بدون مادة محددة" }, ...(subjects.data?.results ?? []).map((x) => ({ value: x.id, label: x.name }))]} />
        )} />
        <Controller name="grade" control={control} render={({ field }) => (
          <Select label="الصف (اختياري)" value={field.value ?? ""}
            onChange={(e) => field.onChange(e.target.value || undefined)}
            options={[{ value: "", label: "بدون صف محدد" }, ...(grades.data?.results ?? []).map((x) => ({ value: x.id, label: x.name }))]} />
        )} />
      </div>
      <p className="-mt-2 text-xs text-ink-400">ربط البنك بمادة وصف يجعله يظهر في مكانه الصحيح عند إنشاء الامتحانات.</p>

      <div className="flex flex-col gap-1.5">
        <label className="text-sm font-medium text-ink">الوصف</label>
        <textarea
          rows={3}
          placeholder="وصف اختياري للبنك..."
          className={`rounded-lg border bg-paper-elevated px-3 py-2 text-sm text-ink outline-none transition-all focus:border-ink focus:ring-2 focus:ring-ink/10 ${
            errors.description ? "border-danger" : "border-line"
          }`}
          {...register("description")}
        />
        {errors.description && (
          <p className="text-xs text-danger">{errors.description.message}</p>
        )}
      </div>

      <FormFooter
        isSubmitting={isSubmitting}
        submitLabel={isEdit ? "حفظ التعديلات" : "حفظ"}
        onCancel={onCancel}
      />
    </form>
  );
}