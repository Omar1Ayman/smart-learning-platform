"use client";
import { formatYear } from "@/lib/utils/numbers";

import { useMutation } from "@tanstack/react-query";
import { FormHint } from "@/components/ui/FormHint";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Mail, ArrowRight, ShieldCheck, KeyRound, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { apiClient } from "@/lib/api/client";
import { PlatformLogo } from "@/components/landing/PlatformLogo";
import { CampusSkyline, MobileCampusBanner } from "@/components/landing/CampusScene";
import { MobileBenefits } from "@/components/landing/MobileBenefits";
import { usePlatformBranding } from "@/lib/api/platformBranding";

// Identifier = email OR mobile number OR student code (same as login).
const schema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "أدخل البريد الإلكتروني أو رقم الجوال أو كود الطالب"),
});
type Values = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const { branding } = usePlatformBranding();
  const { register, handleSubmit, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
  });

  const mutation = useMutation({
    mutationFn: async (data: Values) => {
      await apiClient.post("/auth/password-reset/", data);
    },
    onSuccess: () => setSent(true),
  });

  // ============ SUCCESS STATE ============
  if (sent) {
    return (
      <main className="flex min-h-screen bg-paper items-center justify-center p-6">
        <div className="w-full max-w-lg card p-10 text-center relative overflow-hidden">
          {/* Subtle Glow */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-sm h-32 bg-success/10 blur-[80px] pointer-events-none" />
          
          <div className="relative z-10">
            <div className="mx-auto flex items-center justify-center w-20 h-20 bg-success/10 rounded-full mb-6 border border-success/20">
              <CheckCircle2 size={40} className="text-success" />
            </div>
            <h1 className="text-2xl font-bold font-display text-ink mb-3">
              تم استلام طلبك
            </h1>
            <p className="text-ink-500 mb-8 leading-relaxed max-w-sm mx-auto">
              إذا كان الحساب موجودًا وله بريد إلكتروني مسجل، فستصلك رسالة تحتوي على رابط لإعادة تعيين كلمة المرور.
              <br /><span className="text-sm mt-2 block font-medium">الرابط لمرة واحدة وصالح لمدة ساعة واحدة.</span>
            </p>
            
            <div className="bg-paper-muted p-4 rounded-xl border border-line mb-8 text-sm text-ink-600 flex items-start gap-3 text-start">
              <AlertCircle size={18} className="text-brand-violet dark:text-cyan-300 shrink-0 mt-0.5" />
              <p>لم تجد الرسالة؟ تحقق من مجلد البريد غير المرغوب فيه. وإن لم يكن لحسابك بريد إلكتروني مسجل، فلن يصلك رابط بالبريد أو برسالة نصية؛ اطلب رابط إعادة التعيين من إدارة مؤسستك.</p>
            </div>

            <Link 
              href="/login" 
              className="inline-flex items-center justify-center w-full rounded-xl border border-line bg-paper px-6 py-3.5 text-sm font-bold text-ink transition-colors hover:bg-paper-muted"
            >
              <ArrowRight size={16} className="ml-2" />
              العودة إلى تسجيل الدخول
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // ============ FORM STATE ============
  return (
    <main className="flex min-h-screen bg-paper">
      
      {/* ============ LEFT SIDE: Branding (Desktop) ============ */}
      <div className="hidden lg:flex flex-col justify-between w-[45%] p-12 text-white relative overflow-hidden" style={{ background: `linear-gradient(155deg, #0b1e4b 0%, ${branding.primary_color} 55%, #7c3aed 135%)` }}>
        <div className="absolute top-0 right-0 w-96 h-96 bg-brand-violet/15 blur-[120px] rounded-full pointer-events-none" />
        
        <div className="relative z-10">
          <Link href="/" className="inline-flex items-center gap-3 hover:opacity-80 transition-opacity">
            <PlatformLogo logoUrl={branding.logo_url} primaryColor={branding.primary_color} size={42} className="ring-1 ring-white/30" />
            <span className="text-xl font-bold font-display text-white">
              {branding.platform_name}
            </span>
          </Link>
        </div>

        <div className="relative z-10 mx-auto w-full max-w-xl">
          <h2 className="text-4xl font-bold font-display leading-tight mb-6">
            {branding.copy_texts.auth_forgot_panel_title}
          </h2>
          <p className="text-white/70 text-lg leading-relaxed mb-10">
            {branding.copy_texts.auth_forgot_panel_subtitle}
          </p>
          
          <div className="space-y-5">
            {[
              { icon: ShieldCheck, text: "اتصال عبر HTTPS" },
              { icon: KeyRound, text: "رابط استعادة لمرة واحدة" },
              { icon: Mail, text: "يصل الرابط إلى البريد المسجل في الحساب" }
            ].map((f, i) => (
              <div key={i} className="flex items-center gap-3 text-white/90">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
                  <f.icon className="text-brand-violet dark:text-cyan-300" size={16} />
                </div>
                <span className="font-medium">{f.text}</span>
              </div>
            ))}
          </div>
        </div>

        <CampusSkyline primaryColor={branding.primary_color} className="relative z-10 mx-auto mt-10 block h-32 w-full max-w-md" />
        <div className="relative z-10 text-sm text-white/70">
          <p>© {formatYear(new Date().getFullYear())}{" "}{branding.platform_name}. جميع الحقوق محفوظة.</p>
        </div>
      </div>

      {/* ============ RIGHT SIDE: Form ============ */}
      <div className="flex flex-col justify-center w-full lg:w-[55%] px-6 sm:px-12 lg:px-20 py-12 relative">
        
        <Link 
          href="/login" 
          className="absolute top-8 right-8 inline-flex items-center text-sm font-medium text-ink-500 hover:text-ink transition-colors"
        >
          <ArrowRight size={16} className="ml-1" />
          العودة إلى تسجيل الدخول
        </Link>

        <div className="w-full max-w-md mx-auto">
          <MobileCampusBanner primaryColor={branding.primary_color} title={branding.copy_texts.auth_forgot_panel_title} />
          <MobileBenefits items={["رابط استعادة لمرة واحدة صالح لمدة ساعة", "إن لم يوجد بريد مسجل، اطلب الرابط من إدارة المؤسسة", "بيانات كل مؤسسة معزولة عن غيرها"]} />
          <div className="mb-8 text-center lg:text-start">
            <h1 className="text-3xl font-bold font-display text-ink">{branding.copy_texts.auth_forgot_title}</h1>
            <p className="mt-2 text-ink-500 leading-relaxed">
              إذا كان لحسابك بريد إلكتروني، أدخله وسنرسل إليه رابط إعادة
              تعيين كلمة المرور. أما إن كنت تدخل برقم الجوال أو كود الطالب
              وليس لحسابك بريد إلكتروني، فلن تصلك رسالة نصية (SMS) — اطلب
              رابط إعادة التعيين من مسؤول مدرستك ليشاركه معك.
            </p>
          </div>

          <form
            onSubmit={handleSubmit((v) => mutation.mutate(v))}
            className="space-y-5"
            noValidate
          >
            <FormHint className="sm:col-span-full">بعد الإرسال، إن كان لحسابك بريد إلكتروني مسجل فسيصلك رابط لتعيين كلمة مرور جديدة، ثم تسجّل الدخول بها. إن لم يوجد بريد مسجل، اطلب الرابط من إدارة مؤسستك.</FormHint>
            <Input
              label="البريد الإلكتروني أو رقم الجوال أو كود الطالب"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="name@school.com أو +9665XXXXXXXX أو كود الطالب"
              hint="يُرسل رابط الاستعادة إلى البريد الإلكتروني المسجل في الحساب فقط؛ وإن لم يوجد، تطلب الرابط من إدارة المؤسسة."
              error={errors.identifier?.message}
              {...register("identifier")}
            />

            {mutation.isError && (
              <div className="rounded-xl bg-danger/10 border border-danger/20 px-4 py-3 text-sm font-medium text-danger flex items-start gap-2">
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
                <span>تعذّر إرسال الرابط. يرجى التحقق من اتصالك بالإنترنت والمحاولة مرة أخرى.</span>
              </div>
            )}

            <Button 
              type="submit" 
              disabled={mutation.isPending} 
              className="w-full h-12 text-base font-bold shadow-lg shadow-brand-violet/20 transition-all hover:-translate-y-0.5 mt-2"
            >
              {mutation.isPending ? "جارٍ الإرسال…" : branding.copy_texts.auth_forgot_button}
            </Button>
          </form>

          <div className="mt-8 pt-6 border-t border-line text-center">
            <p className="text-sm text-ink-500">
              {branding.copy_texts.auth_no_account}{" "}
              <Link href="/request-demo" className="font-bold text-ink hover:text-brand-violet dark:hover:text-cyan-300 transition-colors">
                {branding.copy_texts.nav_demo}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}