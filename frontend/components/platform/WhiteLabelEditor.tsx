"use client";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Info, Mail, Palette, Plus, Save, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { getPlatformEmailSettings, sendPlatformTestEmail, updatePlatformBranding, updatePlatformEmailSettings, usePlatformBranding, type PlatformBranding, type PlatformEmailSettings } from "@/lib/api/platformBranding";
import { toastError, toastSuccess } from "@/lib/utils/toast";
import { CopyTextsEditor } from "./CopyTextsEditor";
import { CurrencySelect } from "@/components/ui/CurrencySelect";

export function WhiteLabelEditor() {
  const qc = useQueryClient();
  const { branding, isLoading } = usePlatformBranding();
  const [form, setForm] = useState<PlatformBranding | null>(null);
  const [email, setEmail] = useState<PlatformEmailSettings | null>(null);
  const [smtpPassword, setSmtpPassword] = useState("");
  useEffect(() => { getPlatformEmailSettings().then(setEmail).catch(() => {}); }, []);
  const saveEmail = useMutation({ mutationFn: () => updatePlatformEmailSettings({ ...email!, smtp_password: smtpPassword || undefined }), onSuccess: async (d) => { setEmail(d); setSmtpPassword(""); setForm((f) => f ? { ...f, contact_email: d.contact_email } : f); await qc.invalidateQueries({ queryKey: ["platform-branding"] }); toastSuccess("تم حفظ إعدادات البريد"); }, onError: (e) => toastError(e, "تعذّر حفظ إعدادات البريد.") });
  const testEmail = useMutation({ mutationFn: () => sendPlatformTestEmail(email?.contact_email || form?.contact_email || ""), onSuccess: (d) => toastSuccess(d.detail), onError: (e) => toastError(e, "فشل إرسال رسالة الاختبار.") });
  useEffect(() => { if (!form && !isLoading) setForm(branding); }, [branding, form, isLoading]);
  const save = useMutation({
    mutationFn: () => updatePlatformBranding(form!),
    onSuccess: async (data) => { setForm(data); qc.setQueryData(["platform-branding"], data); await qc.invalidateQueries({ queryKey: ["platform-branding"] }); toastSuccess("تم حفظ الهوية وتطبيقها على المنصة"); },
    onError: (e) => toastError(e, "تعذّر حفظ الهوية."),
  });
  if (!form) return <section className="card p-6 text-sm text-ink-500">جارٍ تحميل إعدادات الهوية…</section>;
  const set = (patch: Partial<PlatformBranding>) => setForm({ ...form, ...patch });
  return (
    <section className="card min-w-0 overflow-hidden" aria-labelledby="white-label">
      <div className="flex items-start gap-3 border-b border-line p-5 sm:p-6">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white" style={{ background: form.primary_color }}><Palette size={21} /></span>
        <div>
          <h2 id="white-label" className="font-display text-lg font-bold text-ink">هوية المنصة والصفحة الرئيسية</h2>
          <p className="mt-1 text-sm leading-6 text-ink-500">هوية ونصوص المنصة لصاحب المنصة فقط: الاسم والشعار والألوان والصور ونصوص الصفحة العامة والدخول وطلب العرض والالتحاق ولوحات التحكم و«عن المنصة» والأسعار والفوتر. تظهر التغييرات بعد الحفظ، والنصوص القانونية وتعليمات الأمان ثابتة.</p>
        </div>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-5 p-4 sm:p-6 lg:grid-cols-2">
        <Input label="اسم المنصة" value={form.platform_name} onChange={(e) => set({ platform_name: e.target.value })} />
        <Input label="رابط الشعار https (اختياري)" dir="ltr" value={form.logo_url} onChange={(e) => set({ logo_url: e.target.value })} placeholder="https://example.com/logo.png" />
        {(["primary_color", "accent_color", "secondary_color"] as const).map((key) => (
          <label key={key} className="flex min-w-0 flex-col gap-1.5 break-words text-sm font-medium text-ink-700">
            {key === "primary_color" ? "اللون الأساسي (أزرق)" : key === "accent_color" ? "لون التمييز (بنفسجي)" : "اللون الثانوي"}
            <span className="flex items-center gap-2">
              <input type="color" value={form[key]} onChange={(e) => set({ [key]: e.target.value })} className="h-11 w-14 cursor-pointer rounded-lg border border-line bg-paper-elevated p-1" />
              <input dir="ltr" value={form[key]} onChange={(e) => set({ [key]: e.target.value })} className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-paper-elevated px-3 text-left" />
            </span>
          </label>
        ))}
        <Input label="النص الصغير فوق العنوان" value={form.hero_eyebrow} onChange={(e) => set({ hero_eyebrow: e.target.value })} />
        <Input label="عنوان الواجهة الرئيسي" value={form.hero_title} onChange={(e) => set({ hero_title: e.target.value })} />
        <label className="flex min-w-0 flex-col gap-1.5 break-words text-sm font-medium text-ink-700 lg:col-span-2">وصف الواجهة
          <textarea value={form.hero_subtitle} onChange={(e) => set({ hero_subtitle: e.target.value })} rows={3} className="w-full min-w-0 rounded-lg border border-line bg-paper-elevated px-3 py-2" />
        </label>
        
        <Input label="رابط صورة الواجهة https (اختياري — يخفي الرسم الافتراضي)" dir="ltr" value={form.hero_image_url} onChange={(e) => set({ hero_image_url: e.target.value })} placeholder="https://example.com/hero.jpg" />
        <Input label="رابط صورة لوحة التحكم https (اختياري — يستبدل صورة المعاينة الافتراضية)" dir="ltr" value={form.dashboard_image_url} onChange={(e) => set({ dashboard_image_url: e.target.value })} placeholder="https://example.com/dashboard.png" />
        <div className="min-w-0 rounded-2xl border border-line p-4 lg:col-span-2">
          <h3 className="font-display font-extrabold text-ink">كاروسيل الصفحة الرئيسية</h3>
          <p className="mt-1 text-xs leading-5 text-ink-500">شرائح صور حقيقية بعناوينها. اتركها فارغة لاستخدام الشرائح الافتراضية.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="flex items-center gap-2 text-sm font-bold text-ink-700"><input type="checkbox" checked={form.carousel_autoplay} onChange={(e) => set({ carousel_autoplay: e.target.checked })} className="h-5 w-5 accent-blue-600" />تشغيل تلقائي</label>
            <Input label="مدة كل شريحة (ثوانٍ ٣–١٥)" type="number" min={3} max={15} value={form.carousel_interval_seconds} onChange={(e) => set({ carousel_interval_seconds: Number(e.target.value) })} />
            <Input label="مدة الانتقال (مللي ثانية)" type="number" min={200} max={2000} step={100} value={form.carousel_transition_ms} onChange={(e) => set({ carousel_transition_ms: Number(e.target.value) })} />
          </div>
          <div className="mt-4 space-y-3">
            {form.carousel_slides.map((slide, i) => (
              <div key={i} className="grid min-w-0 gap-3 rounded-xl bg-paper-muted/60 p-3 sm:grid-cols-[1fr_1fr_auto]">
                <Input label={`رابط صورة الشريحة ${i + 1} https`} dir="ltr" value={slide.image_url} onChange={(e) => set({ carousel_slides: form.carousel_slides.map((s, j) => j === i ? { ...s, image_url: e.target.value } : s) })} placeholder="https://example.com/slide.jpg" />
                <Input label="عنوان الشريحة" value={slide.title} onChange={(e) => set({ carousel_slides: form.carousel_slides.map((s, j) => j === i ? { ...s, title: e.target.value } : s) })} />
                <button type="button" aria-label="حذف الشريحة" onClick={() => set({ carousel_slides: form.carousel_slides.filter((_, j) => j !== i) })} className="self-end rounded-xl border border-line p-3 text-rose-600"><Trash2 size={18} /></button>
                <Input label="وصف الشريحة" value={slide.subtitle} onChange={(e) => set({ carousel_slides: form.carousel_slides.map((s, j) => j === i ? { ...s, subtitle: e.target.value } : s) })} />
              </div>
            ))}
          </div>
          {form.carousel_slides.length < 8 && <button type="button" onClick={() => set({ carousel_slides: [...form.carousel_slides, { image_url: "", title: "", subtitle: "" }] })} className="mt-3 inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2 text-sm font-extrabold text-blue-700"><Plus size={16} />إضافة شريحة</button>}
        </div>
        <Input label="نص زر الواجهة الرئيسي" value={form.hero_cta_label} onChange={(e) => set({ hero_cta_label: e.target.value })} />
        <Input label="نص زر الجولة" value={form.hero_secondary_label} onChange={(e) => set({ hero_secondary_label: e.target.value })} />
        <Input label="ترحيب لوحة التحكم" value={form.dashboard_welcome} onChange={(e) => set({ dashboard_welcome: e.target.value })} />
        <Input label="وصف لوحة التحكم" value={form.dashboard_subtitle} onChange={(e) => set({ dashboard_subtitle: e.target.value })} />
        <Input label="عنوان قسم المؤسسات" value={form.institution_title} onChange={(e) => set({ institution_title: e.target.value })} />
        <Input label="وصف قسم المؤسسات" value={form.institution_subtitle} onChange={(e) => set({ institution_subtitle: e.target.value })} />
        <Input label="عنوان الدعوة الأخيرة" value={form.final_cta_title} onChange={(e) => set({ final_cta_title: e.target.value })} />
        <Input label="وصف الدعوة الأخيرة" value={form.final_cta_subtitle} onChange={(e) => set({ final_cta_subtitle: e.target.value })} />
        <Input label="نص زر الدعوة الأخيرة" value={form.final_cta_label} onChange={(e) => set({ final_cta_label: e.target.value })} />
        <Input label="عنوان الأسعار" value={form.pricing_title} onChange={(e) => set({ pricing_title: e.target.value })} />
        <Input label="وصف الأسعار" value={form.pricing_subtitle} onChange={(e) => set({ pricing_subtitle: e.target.value })} />
        <Input label="ملحوظة الأسعار (اختياري)" value={form.pricing_note} onChange={(e) => set({ pricing_note: e.target.value })} />
        <label className="flex min-w-0 flex-col gap-1.5 break-words text-sm font-medium text-ink-700 lg:col-span-2">نص الفوتر
          <textarea value={form.footer_text} onChange={(e) => set({ footer_text: e.target.value })} rows={2} className="w-full min-w-0 rounded-lg border border-line bg-paper-elevated px-3 py-2" />
        </label>
        <Input label="بريد التواصل" dir="ltr" value={form.contact_email} onChange={(e) => set({ contact_email: e.target.value })} />
        <Input label="هاتف التواصل (اختياري)" dir="ltr" value={form.contact_phone} onChange={(e) => set({ contact_phone: e.target.value })} />
      </div>

      <div className="min-w-0 border-t border-line p-4 sm:p-6">
        <h3 className="flex items-center gap-2 font-bold text-ink"><Mail size={17} /> بريد التواصل والإرسال SMTP</h3>
        <p className="mt-1 text-xs leading-5 text-ink-500">هذا البريد يظهر للزوار ويُستخدم لإرسال التفعيل واستعادة كلمة المرور. ل Gmail استخدم كلمة مرور تطبيق من حساب Google، وليست كلمة مرور حسابك العادية. كلمة المرور تُحفظ مشفرة ولا تظهر مرة أخرى؛ اتركها فارغة للإبقاء على المحفوظة.</p>
        {email ? <div className="mt-4 grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-2">
          <Input label="بريد التواصل الظاهر" dir="ltr" value={email.contact_email} onChange={(e)=>setEmail({...email,contact_email:e.target.value})} />
          <Input label="بريد الإرسال From" dir="ltr" value={email.smtp_from_email} onChange={(e)=>setEmail({...email,smtp_from_email:e.target.value})} />
          <Input label="خادم SMTP" dir="ltr" value={email.smtp_host} onChange={(e)=>setEmail({...email,smtp_host:e.target.value})} placeholder="smtp.gmail.com" />
          <Input label="المنفذ" dir="ltr" type="number" value={String(email.smtp_port)} onChange={(e)=>setEmail({...email,smtp_port:Number(e.target.value)||587})} />
          <Input label="اسم مستخدم SMTP" dir="ltr" value={email.smtp_username} onChange={(e)=>setEmail({...email,smtp_username:e.target.value})} />
          <Input label={email.smtp_password_set ? "كلمة مرور التطبيق (محفوظة — اتركها فارغة للإبقاء عليها)" : "كلمة مرور التطبيق"} dir="ltr" type="password" autoComplete="new-password" value={smtpPassword} onChange={(e)=>setSmtpPassword(e.target.value)} />
          <label className="flex min-h-11 min-w-0 items-center gap-2 break-words text-sm font-medium text-ink-700"><input type="checkbox" className="h-5 w-5 shrink-0" checked={email.smtp_enabled} onChange={(e)=>setEmail({...email,smtp_enabled:e.target.checked})} /> تفعيل الإرسال الحقيقي عبر SMTP</label>
          <label className="flex min-h-11 min-w-0 items-center gap-2 break-words text-sm font-medium text-ink-700"><input type="checkbox" className="h-5 w-5 shrink-0" checked={email.smtp_use_tls} onChange={(e)=>setEmail({...email,smtp_use_tls:e.target.checked})} /> استخدام TLS (المنفذ 587)</label>
          <div className="flex flex-wrap gap-3 lg:col-span-2">
            <Button onClick={()=>saveEmail.mutate()} disabled={saveEmail.isPending}><Save size={16} /> {saveEmail.isPending?"جارٍ الحفظ…":"حفظ إعدادات البريد"}</Button>
            <Button variant="ghost" onClick={()=>testEmail.mutate()} disabled={testEmail.isPending}><Send size={16} /> {testEmail.isPending?"جارٍ الإرسال…":"إرسال رسالة اختبار"}</Button>
          </div>
        </div> : <p className="mt-3 text-sm text-ink-500">جارٍ تحميل إعدادات البريد…</p>}
      </div>
      {([["institution_cards","بطاقات المؤسسات","العنوان","الوصف"],["benefits","المزايا","العنوان","الوصف"],["social_links","روابط التواصل الاجتماعي","الاسم (مثال: X)","رابط https://"]] as const).map(([key,title,ph1,ph2])=>(
        <div key={key} className="min-w-0 border-t border-line p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3"><h3 className="font-bold text-ink">{title}</h3>
          {form[key].length<8 && <Button variant="ghost" onClick={()=>set({[key]:[...form[key],{title:"",detail:""}]} as Partial<PlatformBranding>)}><Plus size={16}/> إضافة</Button>}</div>
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">{form[key].map((n,i)=>(
            <div key={i} className="rounded-xl border border-line bg-paper-muted/50 p-3"><div className="flex gap-2">
              <input aria-label={ph1} value={n.title} onChange={(e)=>set({[key]:form[key].map((x,j)=>j===i?{...x,title:e.target.value}:x)} as Partial<PlatformBranding>)} className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-paper-elevated px-3" placeholder={ph1}/>
              <button aria-label="حذف" onClick={()=>set({[key]:form[key].filter((_,j)=>j!==i)} as Partial<PlatformBranding>)} className="grid h-11 w-11 place-items-center rounded-lg text-danger hover:bg-danger/10"><Trash2 size={17}/></button></div>
              <input aria-label={ph2} dir={key==="social_links"?"ltr":"rtl"} value={n.detail} onChange={(e)=>set({[key]:form[key].map((x,j)=>j===i?{...x,detail:e.target.value}:x)} as Partial<PlatformBranding>)} className="mt-2 min-h-11 w-full rounded-lg border border-line bg-paper-elevated px-3" placeholder={ph2}/></div>))}
          </div>
        </div>))}
      <div className="min-w-0 border-t border-line p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-bold text-ink"><Info size={17} /> صفحة «عن المنصة»</h3>
            <p className="mt-1 text-xs leading-5 text-ink-500">كل نصوص صفحة /about من هنا: العنوان والمقدمة والأقسام (حتى ٨ أقسام). سطر فارغ في المقدمة يعني فقرة جديدة، وكل سطر في نص القسم يظهر كما هو.</p>
          </div>
          <a href="/about" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-bold text-ink-700 hover:bg-ink-50">
            معاينة الصفحة <ExternalLink size={15} />
          </a>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-5">
          <Input label="عنوان صفحة «عن المنصة»" value={form.about_title} onChange={(e) => set({ about_title: e.target.value })} />
          <label className="flex min-w-0 flex-col gap-1.5 break-words text-sm font-medium text-ink-700">مقدمة الصفحة
            <textarea value={form.about_intro} onChange={(e) => set({ about_intro: e.target.value })} rows={5} className="w-full min-w-0 rounded-lg border border-line bg-paper-elevated px-3 py-2 leading-7" />
          </label>
        </div>
        <div className="mb-3 mt-6 flex items-center justify-between gap-3">
          <h4 className="text-sm font-bold text-ink">أقسام الصفحة</h4>
          {form.about_sections.length < 8 && <Button variant="ghost" onClick={() => set({ about_sections: [...form.about_sections, { title: "", body: "" }] })}><Plus size={16} /> إضافة قسم</Button>}
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-2">
          {form.about_sections.map((s, i) => (
            <div key={i} className="rounded-xl border border-line bg-paper-muted/50 p-3">
              <div className="flex gap-2">
                <input aria-label="عنوان القسم" value={s.title} onChange={(e) => set({ about_sections: form.about_sections.map((x, j) => j === i ? { ...x, title: e.target.value } : x) })} className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-paper-elevated px-3 font-bold" placeholder="عنوان القسم" />
                <button aria-label="حذف القسم" onClick={() => set({ about_sections: form.about_sections.filter((_, j) => j !== i) })} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-danger hover:bg-danger/10"><Trash2 size={17} /></button>
              </div>
              <textarea aria-label="نص القسم" value={s.body} onChange={(e) => set({ about_sections: form.about_sections.map((x, j) => j === i ? { ...x, body: e.target.value } : x) })} rows={4} className="mt-2 w-full rounded-lg border border-line bg-paper-elevated px-3 py-2 leading-7" placeholder="نص القسم" />
            </div>
          ))}
        </div>
        <div className="mt-5">
          <Button onClick={() => save.mutate()} disabled={save.isPending}><Save size={16} /> {save.isPending ? "جارٍ الحفظ…" : "حفظ وتطبيق"}</Button>
        </div>
      </div>
      <div className="min-w-0 border-t border-line p-4 sm:p-6">
        <h3 className="font-bold text-ink">العملة الافتراضية والفترة التجريبية</h3>
        <p className="mt-1 max-w-3xl text-xs leading-6 text-ink-500">
          العملة الافتراضية تُستخدم عند إنشاء باقة جديدة، ولكل باقة عملتها الخاصة التي تعدّلها من صفحة الباقات.
          تعطيل الفترة التجريبية يمنع منح تجارب جديدة ولا ينهي التجارب الجارية؛ لإنهاء تجربة مؤسسة بعينها استخدم
          «إنهاء الفترة التجريبية» في صفحة الباقات والاشتراكات.
        </p>
        <div className="mt-4 grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-2">
          <CurrencySelect
            label="العملة الافتراضية للباقات الجديدة"
            value={form.default_currency}
            onChange={(default_currency) => set({ default_currency })}
            hint="مثال: EGP للجنيه المصري، SAR للريال السعودي، USD للدولار الأمريكي، أو أي رمز عملة من ٣ أحرف."
          />
          <label className="flex min-h-11 min-w-0 items-center gap-2 break-words text-sm font-medium text-ink-700">
            <input type="checkbox" className="h-5 w-5 shrink-0" checked={form.trial_enabled} onChange={(e) => set({ trial_enabled: e.target.checked })} />
            تفعيل منح فترة تجريبية للمؤسسات الجديدة
          </label>
          <Input
            label="المدة الافتراضية للفترة التجريبية (أيام)"
            type="number" min={1} max={365}
            value={String(form.trial_default_days)}
            onChange={(e) => set({ trial_default_days: Math.max(1, Math.min(365, Number(e.target.value) || 15)) })}
          />
          <Input
            label="أقصى مدة تجريبية مخصصة (أيام)"
            type="number" min={1} max={365}
            value={String(form.trial_max_days)}
            onChange={(e) => set({ trial_max_days: Math.max(1, Math.min(365, Number(e.target.value) || 365)) })}
          />
        </div>
      </div>
      <CopyTextsEditor value={form.copy_texts} onChange={(copy_texts) => set({ copy_texts })} />
      <div className="border-t border-line px-5 py-4 sm:px-6">
        <Button onClick={() => save.mutate()} disabled={save.isPending}><Save size={16} /> {save.isPending ? "جارٍ الحفظ…" : "حفظ وتطبيق النصوص والهوية"}</Button>
      </div>
      <div className="min-w-0 border-t border-line p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div><h3 className="font-bold text-ink">لوحة إعلانات الصفحة الرئيسية</h3><p className="text-xs text-ink-500">عناوين لوحة إعلانات الواجهة وتفاصيلها.</p></div>
          {form.announcements.length < 6 && <Button variant="ghost" onClick={() => set({ announcements: [...form.announcements, { title: "", detail: "" }] })}><Plus size={16} /> إضافة</Button>}
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          {form.announcements.map((n, i) => (
            <div key={i} className="rounded-xl border border-line bg-paper-muted/50 p-3">
              <div className="flex gap-2">
                <input aria-label="عنوان الإعلان" value={n.title} onChange={(e) => set({ announcements: form.announcements.map((x, j) => j === i ? { ...x, title: e.target.value } : x) })} className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-paper-elevated px-3" placeholder="عنوان الإعلان" />
                <button aria-label="حذف الإعلان" onClick={() => set({ announcements: form.announcements.filter((_, j) => j !== i) })} className="grid h-11 w-11 place-items-center rounded-lg text-danger hover:bg-danger/10"><Trash2 size={17} /></button>
              </div>
              <input aria-label="تفاصيل الإعلان" value={n.detail} onChange={(e) => set({ announcements: form.announcements.map((x, j) => j === i ? { ...x, detail: e.target.value } : x) })} className="mt-2 min-h-11 w-full rounded-lg border border-line bg-paper-elevated px-3" placeholder="التفاصيل" />
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button onClick={() => save.mutate()} disabled={save.isPending}><Save size={16} /> {save.isPending ? "جارٍ الحفظ…" : "حفظ وتطبيق"}</Button>
          <span className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold text-white" style={{ background: form.primary_color }}>{form.platform_name}</span>
          <span className="h-6 w-6 rounded-full border border-line" style={{ background: form.accent_color }} aria-label="معاينة لون التمييز" />
        </div>
      </div>
    </section>
  );
}
