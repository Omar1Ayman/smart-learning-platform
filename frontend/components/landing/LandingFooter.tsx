"use client";
import Link from "next/link";
import { usePlatformBranding } from "@/lib/api/platformBranding";

export function LandingFooter() {
  const { branding } = usePlatformBranding();
  return (
    <footer className="bg-[#0d263f] text-white dark:bg-[#0a1a2e]">
      <div className="grid max-w-6xl gap-10 px-6 py-16 mx-auto md:grid-cols-4 lg:gap-8">
        
        {/* Brand Column */}
        <div className="md:col-span-2">
          <div className="flex items-center gap-3">
            {branding.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={branding.logo_url} alt="" className="h-10 w-10 rounded-xl object-contain" />
            ) : <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-lg font-bold text-white shadow-sm" style={{ background: branding.primary_color }}>{branding.platform_name.charAt(0)}</span>}
            <span className="text-xl font-bold font-display">{branding.platform_name}</span>
          </div>
          <p className="max-w-md mt-6 text-sm leading-relaxed text-white/70">
            منصة تعليمية عربية متكاملة للمدارس والمراكز التعليمية والمدرسين.
            امتحانات، محتوى، طلاب، وتقارير — في مكان واحد.
          </p>
        </div>

        {/* Links Column 1 */}
        <div>
          <p className="mb-4 text-sm font-bold text-white">المنصة</p>
          <ul className="space-y-3 text-sm text-white/70">
            <li>
              <Link href="/#features" className="transition-colors hover:text-white">
                المميزات
              </Link>
            </li>
            <li>
              <Link href="/#pricing" className="transition-colors hover:text-white">
                الأسعار
              </Link>
            </li>
            <li>
              <Link href="/request-demo" className="transition-colors hover:text-white">
                اطلب عرضًا
              </Link>
            </li>
            <li>
              <Link href="/login" className="transition-colors hover:text-white">
                تسجيل الدخول
              </Link>
            </li>
          </ul>
        </div>

        {/* Links Column 2 */}
        <div>
          <p className="mb-4 text-sm font-bold text-white">قانوني ودعم</p>
          <ul className="space-y-3 text-sm text-white/70">
            <li>
              <Link href="/legal/privacy" className="transition-colors hover:text-white">
                سياسة الخصوصية
              </Link>
            </li>
            <li>
              <Link href="/legal/terms" className="transition-colors hover:text-white">
                شروط الاستخدام
              </Link>
            </li>
            <li>
              <a href={`mailto:${branding.contact_email}`} className="transition-colors hover:text-white">
                تواصل معنا
              </a>
            </li>
            {branding.contact_phone && <li><a href={`tel:${branding.contact_phone}`} dir="ltr" className="transition-colors hover:text-white">{branding.contact_phone}</a></li>}
          </ul>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-white/10">
        <div className="flex flex-col items-center justify-between max-w-6xl gap-4 px-6 py-6 mx-auto text-xs text-white/50 sm:flex-row">
          <p>
            <bdi dir="ltr">© {new Date().getFullYear()}</bdi>{" "}{branding.platform_name}. كل الحقوق محفوظة.
          </p>
          <p className="flex items-center gap-1">
            صُنع بحب في مصر 🇪🇬 <span className="mx-1">·</span> عمر أيمن
          </p>
        </div>
      </div>
    </footer>
  );
}