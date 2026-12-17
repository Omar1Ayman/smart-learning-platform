"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/auth/store";
import type { AxiosError } from "axios";

const schema = z.object({
  tenant_name: z.string().min(2, "اسم المؤسسة قصير جدًا").max(255),
  owner_email: z.string().email("بريد إلكتروني غير صالح"),
  owner_password: z.string().min(8, "كلمة المرور يجب أن تكون 8 أحرف على الأقل"),
});
type Values = z.infer<typeof schema>;

export default function SignupPage() {
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    setServerError(null);
    try {
      const { data } = await apiClient.post("/auth/signup/", values);
      const { data: me } = await apiClient.get("/auth/me/", {
        headers: { Authorization: `Bearer ${data.access}` },
      });
      setAuth(data.access, me, data.session_id ?? null);
      router.replace("/dashboard");
    } catch (err) {
      const e = err as AxiosError<{ error?: { detail?: unknown }; owner_email?: string[] }>;
      const detail = e?.response?.data?.error?.detail;
      if (!e?.response) setServerError("تعذّر الاتصال بالسيرفر. تأكد من اتصالك وحاول مجدداً.");
      else if (typeof detail === "string") setServerError(detail);
      else setServerError("تعذّر إنشاء الحساب. تأكد من البيانات وحاول مرة أخرى.");
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper p-6">
      <div className="card w-full max-w-md p-8">
        <h1 className="mb-2 text-2xl font-bold font-display text-ink">ابدأ الآن</h1>
        <p className="mb-6 text-sm text-ink-500">أنشئ حساب مؤسستك وابدأ تجربتك على المنصة.</p>
        {serverError && (
          <div className="mb-4 flex items-center gap-2 rounded-xl bg-danger/10 p-3 text-sm text-danger">
            <AlertCircle size={16} /> {serverError}
          </div>
        )}
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <Input label="اسم المدرسة / المؤسسة" {...register("tenant_name")} placeholder="مدرسة النيل" error={errors.tenant_name?.message} />
          </div>
          <div>
            <Input label="البريد الإلكتروني" {...register("owner_email")} type="email" dir="ltr" placeholder="you@school.com" error={errors.owner_email?.message} />
          </div>
          <div>
            <Input label="كلمة المرور" {...register("owner_password")} type="password" dir="ltr" error={errors.owner_password?.message} />
          </div>
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "جارٍ إنشاء الحساب..." : "إنشاء الحساب"}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-ink-500">
          لديك حساب بالفعل؟ <Link href="/login" className="font-bold text-accent-dark">تسجيل الدخول</Link>
        </p>
      </div>
    </main>
  );
}
