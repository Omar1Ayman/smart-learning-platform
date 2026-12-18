import Link from "next/link";
import { FileQuestion, Home, Mail } from "lucide-react";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { ContactEmailLink } from "@/components/landing/ContactEmailLink";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-6 py-24 relative overflow-hidden">
      <div className="absolute top-4 end-4 z-10 rounded-full border border-line bg-paper-elevated/90 shadow-sm">
        <ThemeToggle />
      </div>
      {/* Background Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md h-[300px] bg-brand-violet/10 blur-[100px] rounded-full pointer-events-none" />
      
      <div className="relative z-10 w-full max-w-lg text-center">
        <div className="mx-auto flex items-center justify-center w-24 h-24 bg-paper-muted rounded-3xl border border-line mb-8 shadow-sm">
          <FileQuestion size={48} className="text-brand-violet dark:text-cyan-300" />
        </div>
        
        <h1 className="text-6xl font-bold font-display text-ink mb-4">
          404
        </h1>
        <h2 className="text-2xl font-bold font-display text-ink mb-3">
          الصفحة غير موجودة
        </h2>
        <p className="text-ink-500 leading-relaxed mb-10 max-w-sm mx-auto">
          عذراً، الرابط الذي تحاول الوصول إليه غير صحيح أو أن الصفحة قد تم نقلها أو حذفها.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link 
            href="/" 
            className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl bg-brand-violet px-6 py-3.5 text-sm font-bold text-white transition-all hover:brightness-110 hover:-translate-y-0.5 shadow-lg shadow-brand-violet/20"
          >
            <Home size={18} className="ml-2" />
            العودة للرئيسية
          </Link>
          <Link
            href="/request-demo"
            className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl border border-line bg-paper-elevated px-6 py-3.5 text-sm font-bold text-ink transition-all hover:bg-paper-muted hover:-translate-y-0.5"
          >
            <Mail size={18} className="ml-2" />
            اطلب عرضًا توضيحيًا
          </Link>
        </div>

        <p className="mt-10 text-sm text-ink-400">
          تحتاج مساعدة؟{" "}
          <ContactEmailLink label="تواصل مع الدعم الفني" className="text-brand-violet dark:text-cyan-300 font-bold hover:underline" />
        </p>
      </div>
    </main>
  );
}