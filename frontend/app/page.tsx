"use client";
import Link from "next/link";
import { ArrowLeft, BarChart3, BellRing, BookOpen, Building2, Check, CheckCircle2, ChevronDown, ClipboardList, GraduationCap, Headset, Megaphone, MonitorSmartphone, QrCode, School, ShieldCheck, Sparkles, Users, Wallet, Zap } from "lucide-react";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { PricingSection } from "@/components/landing/PricingSection";
import { ProductTour } from "@/components/landing/ProductTour";
import { DashboardPreview, StudentPhoto } from "@/components/landing/PremiumHero";
import { StickyCta } from "@/components/landing/StickyCta";
import { InstallAppButton } from "@/components/layout/InstallAppButton";
import { usePlatformBranding } from "@/lib/api/platformBranding";

const roles=[
 {icon:GraduationCap,title:"صاحب المدرسة",text:"الاشتراك والهوية والسياسات والتقارير من لوحة واحدة.",points:["هوية بصرية خاصة","صلاحيات دقيقة","متابعة الرسوم"]},
 {icon:Users,title:"الإدارة والمعلم",text:"الفصول والجدول والحضور وبنك الأسئلة والتصحيح بدون أوراق متناثرة.",points:["حضور QR","امتحانات بمؤقّت","تصحيح تلقائي ومقالي"]},
 {icon:BookOpen,title:"الطالب",text:"يدخل بكود طالب بسيط — لا يحتاج بريدًا إلكترونيًا — ويرى جدوله ونتائجه.",points:["دخول بالكود","جدول وحضور","نتائج فورية"]},
 {icon:BellRing,title:"ولي الأمر",text:"يدخل برقم جواله ويتابع أبناءه: الحضور والرسوم والإعلانات والأعذار.",points:["دخول بالجوال","إعلانات المدرسة","أعذار غياب"]}];
const modules=[
 {icon:ClipboardList,title:"الامتحانات وبنك الأسئلة",text:"اختيار من متعدد وصح/خطأ وقصير ومقالي، مؤقّت وتسليم تلقائي ومراجعة قبل النشر."},
 {icon:QrCode,title:"الحضور والجدول",text:"جلسات حضور وQR وجدول أسبوعي واضح لكل فصل ومعلم وطالب."},
 {icon:Wallet,title:"الرسوم",text:"مطالبات ودفعات جزئية ومتأخرات، وولي الأمر يرى المستحق بوضوح."},
 {icon:Megaphone,title:"الإعلانات والرسائل",text:"إعلان للمدرسة أو فصل أو أولياء الأمور، مع حالة قراءة وإشعارات."},
 {icon:BarChart3,title:"التقارير والدرجات",text:"دفتر درجات ونسب حضور ومتوسطات تساعد الإدارة على قرار سريع."},
 {icon:ShieldCheck,title:"عزل وأمان",text:"كل مدرسة معزولة، وصلاحيات حسب الدور، وروابط تفعيل لمرة واحدة."}];
const journey=[["٧:٣٠ صباحًا","الإدارة تفتح اليوم","الحضور والغياب والجدول وتنبيهات اليوم من لوحة واحدة."],["أثناء الحصة","المعلم يسجّل ويشرح","حضور QR وواجب جديد يصل للطلاب فورًا."],["وقت الامتحان","الطالب يمتحن بكوده","مؤقّت وتسليم تلقائي وتصحيح فوري للموضوعي."],["آخر اليوم","ولي الأمر يطمئن","النتيجة والحضور والمستحق — بلا مكالمات."]];
const steps=[["اطلب عرضًا","اختر الباقة وأرسل بيانات مؤسستك."],["نراجع ونفعّل","صاحب المنصة يعتمد الاشتراك أو التجربة التي يقررها."],["جهّز مدرستك","الفصول والمعلمون والطلاب — كود للطالب وجوال للمعلم وولي الأمر."],["اشتغل يوميًا","جدول وحضور وامتحانات ورسوم وإعلانات من مكان واحد."]];
const faqs=[["هل توجد باقة مجانية أو تسجيل ذاتي؟","لا. الباقات مدفوعة، والانضمام يبدأ بطلب عرض يراجعه صاحب المنصة، وهو من يقرر أي فترة تجريبية."],["هل يحتاج الطالب بريدًا إلكترونيًا؟","لا. الطالب يدخل بكود طالب وكلمة مرور، والمعلم وولي الأمر برقم الجوال."],["هل تستطيع المدرسة استخدام اسمها وألوانها؟","نعم، الهوية المخصصة في الباقة الاحترافية: الاسم والشعار والألوان في اللوحة والصفحة العامة."],["هل تعمل على الجوال؟","نعم، عربية RTL ومصممة للجوال أولًا، ويمكن تثبيتها كتطبيق."],["كيف تُصحح الامتحانات؟","الموضوعية تلقائيًا، والمقالية بتصحيح المعلم، ثم تظهر النتيجة للطالب وولي الأمر."]];

function Heading({eyebrow,title,text}:{eyebrow:string;title:string;text:string}){
 return <div className="mx-auto mb-10 max-w-2xl text-center sm:mb-12"><span className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-paper-elevated/90 px-4 py-2 text-sm font-extrabold text-blue-700 dark:text-cyan-300 shadow-sm"><Sparkles size={15}/>{eyebrow}</span><h2 className="font-display text-3xl font-extrabold leading-tight text-ink sm:text-4xl">{title}</h2><p className="mt-4 leading-8 text-ink-600">{text}</p></div>;
}
const wrap="mx-auto w-full max-w-[90rem] px-3 sm:px-6 lg:px-8";
const card="rounded-[1.5rem] border border-line bg-paper-elevated shadow-[0_18px_40px_-28px_rgba(37,64,175,.45)] dark:shadow-[0_24px_55px_-28px_rgba(0,0,0,.9)]";

export default function LandingPage(){
 const {branding}=usePlatformBranding();
 const words=branding.hero_title.split(" ");
 return <main id="main-content" tabIndex={-1} className="min-h-screen overflow-x-clip bg-paper pb-[calc(6.5rem+env(safe-area-inset-bottom))] text-ink md:pb-0">
  <LandingNavbar/>
  <section className="landing-hero relative isolate overflow-hidden">
   <div className={`${wrap} grid items-center gap-8 pb-12 pt-6 sm:pt-12 lg:grid-cols-2 lg:gap-12 lg:pb-20 lg:pt-16`}>
    <div className="text-center lg:text-start">
     <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-line bg-paper-elevated/85 px-4 py-2 text-xs font-extrabold text-blue-700 shadow-sm dark:text-cyan-300 sm:text-sm"><span className="h-2 w-2 shrink-0 rotate-45 bg-violet-500"/>{branding.hero_eyebrow}</span>
     <h1 className="mx-auto mt-6 max-w-[13ch] font-display text-[2.45rem] font-extrabold leading-[1.18] sm:text-6xl lg:mx-0 lg:text-[4.25rem]">{words.slice(0,-2).join(" ")} <span className="bg-gradient-to-l from-blue-600 via-violet-600 to-cyan-500 bg-clip-text text-transparent">{words.slice(-2).join(" ")}</span></h1>
     <p className="mx-auto mt-4 max-w-xl text-base leading-8 text-ink-600 sm:text-lg sm:leading-9 lg:mx-0">{branding.hero_subtitle}</p>
     <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
      <Link href="/request-demo" className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-blue-600 to-violet-600 px-8 font-extrabold text-white shadow-[0_18px_40px_-14px_rgba(124,58,237,.75)] transition hover:brightness-110 active:scale-[.98]">{branding.hero_cta_label}<ArrowLeft size={19}/></Link>
      <Link href="#tour" className="inline-flex min-h-14 items-center justify-center rounded-2xl border border-line bg-paper-elevated/90 px-8 font-extrabold text-blue-800 shadow-sm transition hover:bg-paper-elevated dark:text-cyan-200 active:scale-[.98]">{branding.hero_secondary_label}</Link>
     </div>
     <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-ink-500 lg:mx-0">بعد طلب العرض نراجع بيانات مؤسستك ونتواصل معك للتفعيل — لا يُنشأ حساب تلقائيًا.</p>
     <ul className="mt-7 flex flex-wrap justify-center gap-x-6 gap-y-2.5 text-sm font-bold text-ink-700 lg:justify-start">{["الطالب يدخل بكود","المعلم وولي الأمر بالجوال","عربي RTL بالكامل"].map(x=><li key={x} className="inline-flex items-center gap-1.5"><CheckCircle2 size={17} className="text-violet-600 dark:text-violet-300"/>{x}</li>)}</ul>
     <div className="mt-5 flex justify-center lg:justify-start"><InstallAppButton/></div>
    </div>
    <StudentPhoto heroImageUrl={branding.hero_image_url}/>
   </div>
  </section>

  <section className="landing-section-alt py-10 sm:py-14"><div className="mx-auto w-full max-w-[90rem] px-3 sm:px-6 lg:px-8">
   <div className="mb-6 text-center"><span className="mb-3 inline-flex items-center gap-2 rounded-full border border-line bg-paper-muted px-4 py-1.5 text-sm font-extrabold text-blue-700 dark:text-cyan-300"><Sparkles size={15}/>لوحة التحكم</span><h2 className="font-display text-3xl font-extrabold leading-tight text-ink sm:text-4xl">شوف مدرستك من جوه</h2><p className="mx-auto mt-3 max-w-xl leading-8 text-ink-600">الحضور والامتحانات والرسوم والإعلانات — كلها قدامك في لوحة واحدة واضحة.</p></div>
   <DashboardPreview/>
  </div></section>

  <section className="border-b border-line bg-paper-elevated"><div className={`${wrap} grid grid-cols-2 gap-2 py-6 text-center lg:grid-cols-4`}>{[["٥ أدوار","مالك · إدارة · معلم · طالب · ولي أمر"],["٤ أنواع أسئلة","حتى المقالي بتصحيح المعلم"],["دخول بلا بريد","كود طالب ورقم جوال"],["هوية خاصة","اسم وشعار وألوان مدرستك"]].map(([a,b])=><div key={a} className="px-2 py-2"><p className="font-display text-xl font-extrabold sm:text-2xl">{a}</p><p className="mt-1 text-xs leading-5 text-ink-500">{b}</p></div>)}</div></section>

  <section className="py-14 sm:py-20"><div className={wrap}>
   <Heading eyebrow="مناسبة لمؤسستك" title={branding.institution_title} text={branding.institution_subtitle}/>
   <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{branding.institution_cards.map((c,i)=>{const icons=[School,Building2,BookOpen,GraduationCap];const grads=["from-blue-500 to-blue-700","from-violet-500 to-fuchsia-600","from-cyan-500 to-blue-600","from-indigo-500 to-violet-700"];const Icon=icons[i%4];return <article key={c.title} className={`${card} p-5 text-center transition hover:-translate-y-1`}><span className={`mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-bl text-white shadow-lg ${grads[i%4]}`}><Icon size={26}/></span><h3 className="mt-4 font-display text-base font-extrabold sm:text-lg">{c.title}</h3><p className="mt-1 text-xs leading-5 text-ink-500 sm:text-sm">{c.detail}</p></article>})}</div>
   <div className="mt-5 grid gap-3 rounded-[1.5rem] border border-line bg-gradient-to-l from-blue-50 via-paper-elevated to-violet-50 dark:from-blue-950/60 dark:via-paper-elevated dark:to-violet-950/60 p-4 sm:grid-cols-2 lg:grid-cols-4">{branding.benefits.map((c,i)=>{const icons=[Zap,MonitorSmartphone,ShieldCheck,Headset];const Icon=icons[i%4];return <div key={c.title} className="flex items-center gap-3 rounded-2xl bg-paper-elevated/85 p-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-cyan-300"><Icon size={20}/></span><span><b className="block text-sm">{c.title}</b><span className="text-xs text-ink-500">{c.detail}</span></span></div>})}</div>
  </div></section>

  <section id="roles" className="landing-section-alt scroll-mt-24 py-14 sm:py-20"><div className={wrap}>
   <Heading eyebrow="تجربة لكل دور" title="كل شخص يرى ما يحتاجه فقط" text="صلاحيات وواجهات منفصلة للإدارة والمعلم والطالب وولي الأمر — بلا فوضى وبلا بيانات زائدة."/>
   <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{roles.map(r=><article key={r.title} className={`${card} p-6 transition hover:-translate-y-1`}><span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-bl from-blue-600 to-violet-600 text-white shadow-lg"><r.icon size={22}/></span><h3 className="mt-5 font-display text-xl font-extrabold">{r.title}</h3><p className="mt-2 text-sm leading-7 text-ink-600">{r.text}</p><ul className="mt-4 space-y-2 text-sm font-medium">{r.points.map(p=><li key={p} className="flex gap-2"><Check size={16} className="mt-1 shrink-0 text-violet-600 dark:text-violet-300"/>{p}</li>)}</ul></article>)}</div>
  </div></section>

  <section id="tour" className="scroll-mt-24 py-14 sm:py-20"><div className={wrap}><Heading eyebrow="جولة داخل المنصة" title="شاهد يوم كل دور" text="اختر الدور لترى ما يفتحه أولًا كل صباح، وما لا يراه أبدًا."/><ProductTour primaryColor={branding.primary_color}/></div></section>

  <section id="features" className="landing-section-alt scroll-mt-24 py-14 sm:py-20"><div className={wrap}>
   <Heading eyebrow="وحدات المنصة" title="من الجدول إلى النتيجة" text="أدوات يومية مترابطة: ما يُسجّل في الحضور والامتحان يصل للإدارة وولي الأمر."/>
   <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{modules.map(m=><article key={m.title} className={`${card} p-6 transition hover:-translate-y-1`}><span className="grid h-11 w-11 place-items-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-cyan-300"><m.icon size={21}/></span><h3 className="mt-4 font-display text-lg font-extrabold">{m.title}</h3><p className="mt-2 text-sm leading-7 text-ink-600">{m.text}</p></article>)}</div>
   <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{journey.map(([time,title,text],i)=><article key={title} className="rounded-[1.5rem] border border-line bg-gradient-to-b from-paper-elevated to-violet-50/60 dark:to-violet-950/40 p-6"><span className="inline-flex rounded-full bg-gradient-to-l from-blue-600 to-violet-600 px-3 py-1 text-xs font-extrabold text-white">{time}</span><h3 className="mt-4 font-display text-lg font-extrabold">{i+1}. {title}</h3><p className="mt-2 text-sm leading-7 text-ink-600">{text}</p></article>)}</div>
  </div></section>

  <section id="how-it-works" className="scroll-mt-24 py-14 sm:py-20"><div className={wrap}>
   <Heading eyebrow="كيف تبدأ" title="أربع خطوات واضحة" text="لا تسجيل ذاتي ولا باقة مجانية: الانضمام بمراجعة صاحب المنصة حتى تبدأ مدرستك بإعداد صحيح."/>
   <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{steps.map(([t,d],i)=><li key={t} className={`${card} p-6`}><span className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-bl from-blue-600 to-violet-600 font-display font-extrabold text-white">{i+1}</span><h3 className="mt-4 font-display text-lg font-extrabold">{t}</h3><p className="mt-2 text-sm leading-7 text-ink-600">{d}</p></li>)}</ol>
  </div></section>

  <PricingSection/>

  <section id="faq" className="scroll-mt-24 py-14 sm:py-20"><div className="mx-auto w-full max-w-4xl px-3 sm:px-6">
   <Heading eyebrow="الأسئلة الشائعة" title="قبل أن تطلب العرض" text="إجابات صريحة عن الاشتراك والدخول والهوية والجوال."/>
   <div className="space-y-3">{faqs.map(([q,a],i)=><details key={q} open={i===0} className="group rounded-2xl border border-line bg-paper-elevated shadow-sm"><summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 p-5 font-extrabold marker:hidden [&::-webkit-details-marker]:hidden">{q}<ChevronDown className="shrink-0 transition group-open:rotate-180" size={18}/></summary><p className="border-t border-line p-5 text-sm leading-8 text-ink-600">{a}</p></details>)}</div>
  </div></section>

  <section className="px-3 pb-14 sm:px-6 sm:pb-20"><div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-gradient-to-l from-blue-700 via-indigo-700 to-violet-700 px-5 py-14 text-center text-white shadow-[0_30px_70px_-30px_rgba(79,70,229,.8)] sm:px-12">
   <GraduationCap className="mx-auto" size={42}/><h2 className="mt-5 font-display text-3xl font-extrabold leading-tight sm:text-4xl">{branding.final_cta_title}</h2><p className="mx-auto mt-4 max-w-xl leading-8 text-white/85">{branding.final_cta_subtitle}</p>
   <Link href="/request-demo" className="mt-8 inline-flex min-h-14 items-center gap-2 rounded-2xl bg-white px-8 font-extrabold text-blue-800 shadow-xl transition hover:-translate-y-0.5 active:scale-[.98]">{branding.final_cta_label}<ArrowLeft size={18}/></Link>
  </div></section>
  <LandingFooter/><StickyCta primaryColor={branding.primary_color}/>
 </main>;
}
