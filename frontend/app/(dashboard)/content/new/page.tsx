"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ContentForm } from "@/components/content/ContentForm";
import { Button } from "@/components/ui/Button";
import { PageShell } from "@/components/ui/PageShell";
import { FormHint } from "@/components/ui/FormHint";
import {
  createContent,
  type ContentType,
  type UploadProgress,
} from "@/lib/api/content";
import { useCanWriteContent } from "@/lib/auth/useCanWrite";
import { toastError, toastSuccess } from "@/lib/utils/toast";
import type { ContentFormValues } from "@/lib/validation/schemas";

const PRESELECTABLE_TYPES: ContentType[] = ["PDF", "TEXT", "EXTERNAL_LINK"];

function NewContentForm() {
  const searchParams = useSearchParams();
  const typeParam = searchParams.get("type") as ContentType | null;
  const initialContentType =
    typeParam && PRESELECTABLE_TYPES.includes(typeParam) ? typeParam : undefined;
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = useCanWriteContent();

  async function handleCreate(
    values: ContentFormValues,
    file: File | null,
    onProgress?: UploadProgress,
  ) {
    try {
      await createContent({ ...values, file: file ?? undefined }, onProgress);
      await queryClient.invalidateQueries({ queryKey: ["content"] });
      toastSuccess("تمت إضافة المادة التعليمية");
      router.replace("/content");
    } catch (error) {
      toastError(error, "تعذّرت إضافة المادة التعليمية.");
    }
  }

  if (!canWrite) {
    return (
      <PageShell
        title="إضافة مادة تعليمية"
        description="إضافة المواد التعليمية متاحة للمستخدمين المخوّلين فقط."
      >
        <div className="card flex flex-col items-start gap-4 p-5">
          <p className="text-sm text-ink-600">
            لا تملك صلاحية إضافة مادة تعليمية.
          </p>
          <Button variant="secondary" onClick={() => router.replace("/content")}>
            العودة إلى المكتبة
          </Button>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell
      title="إضافة مادة تعليمية"
      description="أدخل بيانات المادة وحدد من سيشاهدها. لن تُحفظ إلا بعد الضغط على زر الإضافة."
      breadcrumb={
        <Link
          href="/content"
          className="text-sm font-medium text-accent-dark hover:underline"
        >
          المكتبة التعليمية
        </Link>
      }
    >
      <FormHint className="mx-auto mb-4 w-full max-w-3xl">بعد الضغط على زر الإضافة ستنتقل إلى المكتبة التعليمية وستجد المادة هناك، وستصل إلى الطلاب الذين حددتهم حسب إعدادات الظهور.</FormHint>
      <div className="card mx-auto w-full max-w-3xl p-4 sm:p-6">
        <ContentForm
          onSubmit={handleCreate}
          onCancel={() => router.push("/content")}
          initialContentType={initialContentType}
        />
      </div>
    </PageShell>
  );
}

export default function NewContentPage() {
  return (
    <Suspense>
      <NewContentForm />
    </Suspense>
  );
}
