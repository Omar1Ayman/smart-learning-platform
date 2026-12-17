import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpLeft,
  BarChart3,
  BookOpen,
  Building2,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  GraduationCap,
  Layers3,
  Pencil,
  Play,
  Ruler,
  School,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
  Zap,
} from "lucide-react";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { BulletinBoard, TimetablePreview } from "@/components/landing/SchoolScenes";
import { PricingSection } from "@/components/landing/PricingSection";
import { HeroScene } from "@/components/landing/HeroScene";
import { AnimatedCounter, Reveal, RotatingWord } from "@/components/landing/Motion";

const features = [
  {
    icon: ClipboardList,
    title: "إنشاء وإدارة الامتحانات",
    description: "جهّز امتحاناتك ونظّم أسئلتك، مع إمكانية استخدام أنواع مختلفة من الأسئلة.",
    tag: "إدارة الامتحانات",
    className: "md:col-span-2",
  },
  {
    icon: BarChart3,
    title: "متابعة أداء الطلاب",
    description: "تابع نتائج الطلاب واستفد من التقارير في فهم مستوى الأداء وتحديد نقاط التحسين.",
    tag: "التقارير",
    className: "",
  },
  {
    icon: BookOpen,
    title: "بنك الأسئلة",
    description: "نظّم الأسئلة حسب الصف والمادة والتصنيف لتسهيل الوصول إليها وإعادة استخدامها.",
    tag: "تنظيم المحتوى",
    className: "",
  },
  {
    icon: CheckCircle2,
    title: "التصحيح التلقائي",
    description: "تقليل العمل اليدوي في تصحيح أسئلة الاختيار من متعدد والصح والخطأ.",
    tag: "التصحيح",
    className: "",
  },
  {
    icon: Video,
    title: "المحتوى التعليمي",
    description: "اجمع الملفات والفيديوهات والنصوص والروابط التعليمية في مكان منظم.",
    tag: "المحتوى",
    className: "",
  },
  {
    icon: Users,
    title: "إدارة المستخدمين",
    description: "نظّم حسابات الطلاب والمعلمين والمجموعات بما يناسب طبيعة مؤسستك.",
    tag: "إدارة المؤسسة",
    className: "md:col-span-3",
  },
];

const audiences = [
  {
    icon: GraduationCap,
    title: "المدرسون",
    description: "نظّم امتحاناتك وأسئلتك وتابع نتائج طلابك من مكان واحد.",
  },
  {
    icon: Users,
    title: "المراكز التعليمية",
    description: "اجمع إدارة الطلاب والمعلمين والمجموعات والامتحانات في منصة واحدة.",
  },
  {
    icon: School,
    title: "المدارس",
    description: "وفّر بيئة رقمية تساعد على تنظيم العملية التعليمية ومتابعة الأداء.",
  },
];

const steps = [
  {
    number: "٠١",
    icon: Building2,
    title: "اطلب عرضًا توضيحيًا",
    description: "أرسل طلبك وسيتواصل معك فريق المنصة لمراجعة احتياجات مؤسستك واعتماد الاشتراك أو الفترة التجريبية المناسبة.",
  },
  {
    number: "٠٢",
    icon: BookOpen,
    title: "أضف المحتوى والأسئلة",
    description: "نظّم المواد التعليمية وبنك الأسئلة وفق احتياجاتك.",
  },
  {
    number: "٠٣",
    icon: ClipboardList,
    title: "أنشئ الامتحانات",
    description: "جهّز الامتحان وحدد الأسئلة والإعدادات المناسبة له.",
  },
  {
    number: "٠٤",
    icon: BarChart3,
    title: "تابع النتائج",
    description: "راجع نتائج الطلاب واستفد من التقارير المتاحة لمتابعة الأداء.",
  },
];

const faqs = [
  {
    question: "هل المنصة مناسبة للمدارس والمراكز التعليمية؟",
    answer: "المنصة تستهدف المدرسين والمراكز والمدارس، وتوفر أدوات لتنظيم المستخدمين والمحتوى والامتحانات. يمكنك طلب عرض توضيحي لمناقشة احتياجات مؤسستك.",
  },
  {
    question: "ما أنواع الأسئلة التي يمكن استخدامها؟",
    answer: "تشمل الأنواع المذكورة في المنصة أسئلة الاختيار من متعدد، والأسئلة المقالية، وأسئلة الصح والخطأ.",
  },
  {
    question: "هل يمكن تصحيح الامتحانات تلقائيًا؟",
    answer: "تدعم المنصة التصحيح التلقائي لأسئلة الاختيار من متعدد والصح والخطأ. أما الأسئلة المقالية فتحتاج إلى آلية تصحيح مناسبة لطبيعتها.",
  },
  {
    question: "هل يمكن إضافة محتوى تعليمي؟",
    answer: "يمكن تنظيم أنواع متعددة من المحتوى، مثل ملفات PDF والفيديوهات والنصوص والروابط التعليمية.",
  },
  {
    question: "كيف يمكنني معرفة الأسعار والتفاصيل؟",
    answer: "الباقات مدفوعة (الأساسية والاحترافية) ولا توجد باقة مجانية أو تسجيل ذاتي. أرسل طلب عرض توضيحي بالباقة التي تهمك، وسيراجع فريق المنصة طلبك ويناقش معك التفاصيل وإمكانية فترة تجريبية بعد الاعتماد.",
  },
  {
    question: "هل يمكنني مشاهدة المنصة قبل اتخاذ القرار؟",
    answer: "يمكنك طلب عرض توضيحي للتعرف على واجهة المنصة وطريقة عمل الأدوات المتاحة.",
  },
];

/** Honest capability counters (no invented customer numbers). */
const stats = [
  { value: 5, suffix: "", label: "أدوار للمستخدمين", hint: "مالك، مدير، معلم، طالب، ولي أمر" },
  { value: 3, suffix: "", label: "أنواع أسئلة", hint: "اختيار من متعدد، مقالي، صح وخطأ" },
  { value: 4, suffix: "", label: "أنواع محتوى", hint: "ملفات، فيديو، نصوص، روابط" },
  { value: 100, suffix: "٪", label: "واجهة عربية", hint: "تجربة RTL كاملة من أول يوم" },
];

const subjects = [
  { name: "رياضيات", color: "#ef4444" },
  { name: "لغة عربية", color: "#3b82f6" },
  { name: "علوم", color: "#10b981" },
  { name: "لغة إنجليزية", color: "#f59e0b" },
  { name: "دراسات اجتماعية", color: "#8b5cf6" },
  { name: "حاسب آلي", color: "#0e7c86" },
  { name: "تربية فنية", color: "#ec4899" },
  { name: "تربية رياضية", color: "#f97316" },
];

function SectionHeading({ eyebrow, title, description }: { eyebrow: string; title: ReactNode; description: string }) {
  return (
    <Reveal className="mx-auto mb-14 max-w-2xl text-center">
      <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/10 px-4 py-2 text-sm font-semibold text-accent-dark dark:text-accent-light">
        <Sparkles size={15} aria-hidden="true" />
        {eyebrow}
      </span>
      <h2 className="font-display text-3xl font-bold leading-tight text-ink sm:text-4xl md:text-5xl">
        {title}
      </h2>
      <p className="mt-5 text-base leading-8 text-ink-500 sm:text-lg">
        {description}
      </p>
    </Reveal>
  );
}

const EDGES = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899"];
function FeatureCard({ icon: Icon, title, description, tag, className, edge }: (typeof features)[number] & { edge: number }) {
  return (
    <article
      style={{ borderInlineStartWidth: 6, borderInlineStartColor: EDGES[edge % EDGES.length] }}
      className={`group lp-shine h-full rounded-2xl border border-line bg-paper-elevated p-6 transition-all duration-300 hover:-translate-y-2 hover:rotate-[0.4deg] hover:border-accent/40 hover:shadow-card-hover sm:p-8 ${className}`}
    >
      <div className="mb-6 flex items-center justify-between">
        <div className="lp-wiggle flex h-12 w-12 items-center justify-center rounded-xl bg-accent/10 text-accent transition-colors duration-300 group-hover:bg-accent group-hover:text-white">
          <Icon size={23} aria-hidden="true" />
        </div>
        <span className="rounded-full bg-paper-muted px-3 py-1.5 text-xs font-medium text-ink-500">{tag}</span>
      </div>
      <h3 className="text-xl font-bold text-ink">{title}</h3>
      <p className="mt-3 max-w-xl text-sm leading-7 text-ink-500 sm:text-base">{description}</p>
    </article>
  );
}

export default function LandingPage() {
  return (
    <main className="min-h-screen overflow-x-clip bg-paper text-ink">
      <LandingNavbar />

      {/* ================= HERO ================= */}
      <section className="relative isolate overflow-hidden pb-14 pt-12 sm:pb-20 sm:pt-16 lg:pt-20">
        {/* backdrop: notebook dots + warm/teal glows */}
        <div className="lp-dots pointer-events-none absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_top,black,transparent_72%)]" aria-hidden="true" />
        <div className="lp-glow pointer-events-none absolute -top-32 start-0 -z-10 h-96 w-96 rounded-full bg-accent/20 blur-3xl" aria-hidden="true" />
        <div className="lp-glow pointer-events-none absolute -bottom-40 end-0 -z-10 h-96 w-96 rounded-full bg-[#0e7c86]/20 blur-3xl" aria-hidden="true" />

        {/* floating school-supply bubbles (desktop) */}
        <div className="pointer-events-none absolute inset-0 -z-[5] hidden lg:block" aria-hidden="true">
          <span className="lp-float absolute start-[4%] top-24 grid h-14 w-14 place-items-center rounded-2xl border border-line bg-paper-elevated/80 text-accent shadow-card backdrop-blur" style={{ "--lp-rot": "-8deg" } as CSSProperties}>
            <Pencil size={24} />
          </span>
          <span className="lp-float-delay absolute start-[42%] top-10 grid h-12 w-12 place-items-center rounded-2xl border border-line bg-paper-elevated/80 text-[#0e7c86] shadow-card backdrop-blur dark:text-teal-300" style={{ "--lp-rot": "7deg" } as CSSProperties}>
            <Calculator size={22} />
          </span>
          <span className="lp-float-slow absolute bottom-40 start-[2%] grid h-12 w-12 place-items-center rounded-2xl border border-line bg-paper-elevated/80 text-[#8b5cf6] shadow-card backdrop-blur" style={{ "--lp-rot": "6deg" } as CSSProperties}>
            <Ruler size={22} />
          </span>
          <span className="lp-float absolute end-[3%] top-40 grid h-14 w-14 place-items-center rounded-2xl border border-line bg-paper-elevated/80 text-success shadow-card backdrop-blur" style={{ "--lp-rot": "8deg" } as CSSProperties}>
            <BookOpen size={24} />
          </span>
        </div>

        <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-[0.92fr_1.08fr] lg:gap-12">
          <div className="relative z-10 text-start">
            <div className="lp-rise inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/10 px-4 py-2 text-xs font-semibold text-accent-dark dark:text-accent-light sm:text-sm">
              <Sparkles size={15} aria-hidden="true" /> منصة مدرستك الذكية
              <span className="lp-pulse-dot h-2 w-2 rounded-full bg-success text-success" aria-hidden="true" />
            </div>
            <h1
              className="lp-rise mt-6 max-w-xl font-display text-4xl font-extrabold leading-[1.35] tracking-tight text-ink sm:text-5xl md:text-6xl"
              style={{ "--lp-delay": "120ms" } as CSSProperties}
            >
              مدرسة منظمة،
              <span className="block">طلاب يتقدمون،</span>
              <span className="block">وإدارة <span className="lp-marker">بلا فوضى</span></span>
            </h1>
            <p
              className="lp-rise mt-6 max-w-xl text-base leading-8 text-ink-500 sm:text-lg sm:leading-9"
              style={{ "--lp-delay": "240ms" } as CSSProperties}
            >
              منصة عربية تجمع{" "}
              <RotatingWord
                words={["الامتحانات", "الطلاب والمعلمين", "المحتوى التعليمي", "النتائج والتقارير"]}
                className="font-display font-extrabold text-[#0e7c86] dark:text-teal-300"
              />{" "}
              في مساحة واحدة — ابدأ من تنظيم يومك الدراسي، ثم تابع التقدم من لوحة واضحة لفريقك كله.
            </p>
            <div
              className="lp-rise mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center"
              style={{ "--lp-delay": "360ms" } as CSSProperties}
            >
              <Link href="/request-demo" className="group lp-shine inline-flex min-h-12 items-center justify-center gap-3 rounded-xl bg-ink px-6 py-3 text-sm font-bold text-paper shadow-lg shadow-ink/15 transition-all hover:-translate-y-0.5 hover:bg-ink-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
                اطلب عرضًا توضيحيًا
                <ArrowLeft size={18} className="transition-transform group-hover:-translate-x-1" aria-hidden="true" />
              </Link>
              <Link href="/request-demo" className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-paper-elevated px-6 py-3 text-sm font-semibold text-ink transition-all hover:-translate-y-0.5 hover:bg-paper-muted">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-accent/15 text-accent-dark transition-transform group-hover:scale-110 dark:text-accent-light">
                  <Play size={12} aria-hidden="true" />
                </span>
                اطلب عرضًا توضيحيًا
              </Link>
            </div>
            <p className="lp-rise mt-5 text-sm text-ink-500" style={{ "--lp-delay": "460ms" } as CSSProperties}>
              أو شاهد <Link href="/s/nile-international" className="font-bold text-accent-dark underline decoration-accent/50 underline-offset-4 transition-colors hover:text-accent dark:text-accent-light">مثالًا لصفحة مدرسة على المنصة</Link>
            </p>
            <div
              className="lp-rise mt-7 flex flex-wrap gap-x-5 gap-y-3 border-t border-line pt-5 text-xs text-ink-500"
              style={{ "--lp-delay": "560ms" } as CSSProperties}
            >
              <span className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-success" /> صلاحيات حسب الدور</span>
              <span className="inline-flex items-center gap-2"><CheckCircle2 size={15} className="text-success" /> تنظيم من مكان واحد</span>
              <span className="inline-flex items-center gap-2"><GraduationCap size={15} className="text-success" /> تجربة عربية بالكامل</span>
            </div>
          </div>

          <div className="lp-rise pb-6 lg:pb-4" style={{ "--lp-delay": "200ms" } as CSSProperties}>
            <HeroScene />
          </div>
        </div>

        {/* animated counters */}
        <div className="mx-auto mt-16 max-w-7xl px-5 sm:px-8">
          <Reveal variant="zoom">
            <div className="grid grid-cols-2 overflow-hidden rounded-3xl border border-line bg-paper-elevated/80 shadow-card backdrop-blur lg:grid-cols-4">
              {stats.map((stat, i) => (
                <div
                  key={stat.label}
                  className={`group px-6 py-7 text-center transition-colors hover:bg-accent/5 ${i > 0 ? "border-line max-lg:odd:border-s lg:border-s" : ""} ${i >= 2 ? "max-lg:border-t max-lg:border-line" : ""}`}
                >
                  <p className="font-display text-4xl font-extrabold text-ink transition-transform duration-300 group-hover:scale-110 sm:text-5xl">
                    <AnimatedCounter value={stat.value} suffix={stat.suffix} />
                  </p>
                  <p className="mt-2 text-sm font-bold text-ink">{stat.label}</p>
                  <p className="mt-1 text-xs leading-5 text-ink-500">{stat.hint}</p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* subject ticker */}
      <div className="relative overflow-hidden border-y border-line bg-paper-muted/60 py-4" aria-hidden="true">
        <div className="lp-marquee">
          {[...subjects, ...subjects].map((subject, i) => (
            <span key={i} className="flex shrink-0 items-center gap-2.5 pe-10 font-display text-sm font-bold text-ink-600">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: subject.color }} />
              {subject.name}
            </span>
          ))}
        </div>
        <div className="pointer-events-none absolute inset-y-0 start-0 w-16 bg-gradient-to-l from-transparent to-paper-muted" />
        <div className="pointer-events-none absolute inset-y-0 end-0 w-16 bg-gradient-to-r from-transparent to-paper-muted" />
      </div>

      {/* ================= SCHOOL DAY ================= */}
      <section className="py-16 sm:py-24" aria-labelledby="school-day">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <SectionHeading
            eyebrow="يوم دراسي كامل"
            title={<>من <span className="title-marker">جدول الحصص</span> إلى لوحة الإعلانات</>}
            description="كل ما تعرفه في مدرستك: الجدول الأسبوعي بألوان المواد، والإعلانات المثبّتة، ومتابعة الحضور والامتحانات."
          />
          <div className="grid items-start gap-8 lg:grid-cols-[1.3fr_1fr]">
            <Reveal variant="start">
              <div className="transition-transform duration-500 hover:-rotate-[0.5deg]">
                <TimetablePreview />
              </div>
            </Reveal>
            <Reveal variant="end" delay={150}>
              <div className="transition-transform duration-500 hover:rotate-[0.5deg]">
                <BulletinBoard />
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ================= AUDIENCE ================= */}
      <section className="border-y border-line bg-paper-muted/50 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <SectionHeading eyebrow="لمن صُممت المنصة؟" title="حل واحد لاحتياجات تعليمية مختلفة" description="سواء كنت مدرسًا مستقلًا أو تدير مركزًا تعليميًا أو مدرسة، يمكنك التعرف على الأدوات التي تساعدك في تنظيم عملك." />
          <div className="grid gap-5 md:grid-cols-3">
            {audiences.map((audience, i) => (
              <Reveal key={audience.title} delay={i * 130}>
                <article className="group notebook-card h-full p-7 ps-10 transition-all duration-300 hover:-translate-y-2 hover:shadow-card-hover">
                  <div className="lp-wiggle mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/10 text-accent transition-colors duration-300 group-hover:bg-accent group-hover:text-white">
                    <audience.icon size={27} aria-hidden="true" />
                  </div>
                  <h3 className="text-xl font-bold text-ink">{audience.title}</h3>
                  <p className="mt-3 text-sm leading-7 text-ink-500">{audience.description}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ================= FEATURES ================= */}
      <section id="features" className="relative scroll-mt-24 overflow-hidden py-20 sm:py-28">
        <div className="lp-dots pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" aria-hidden="true" />
        <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
          <SectionHeading eyebrow="إمكانيات المنصة" title="كل أدواتك التعليمية في مكان واحد" description="بدلًا من توزيع العمل بين أدوات متعددة، اجمع المهام التعليمية والإدارية الأساسية داخل مساحة عمل منظمة." />
          <div className="grid gap-5 md:grid-cols-3">
            {features.map((feature, i) => (
              <Reveal key={feature.title} delay={(i % 3) * 120} className={feature.className}>
                <FeatureCard {...feature} edge={i} className="" />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ================= HOW IT WORKS ================= */}
      <section id="how-it-works" className="scroll-mt-24 border-y border-line bg-paper-muted/50 py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <SectionHeading eyebrow="طريقة العمل" title="ابدأ بخطوات واضحة" description="تصور مبسط لطريقة تنظيم العمل على المنصة من تجهيز المؤسسة وحتى متابعة نتائج الطلاب." />
          <div className="relative grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
            <div className="lp-path absolute inset-x-10 top-8 hidden h-0.5 lg:block" aria-hidden="true" />
            {steps.map((step, i) => (
              <Reveal key={step.number} delay={i * 160} variant="zoom">
                <article className="group relative text-center lg:text-start">
                  <div className="relative mx-auto mb-6 grid h-16 w-16 place-items-center rounded-2xl border border-accent/30 bg-paper-elevated text-accent shadow-card transition-all duration-300 group-hover:-translate-y-1.5 group-hover:rotate-[-4deg] group-hover:bg-accent group-hover:text-white lg:mx-0">
                    <step.icon size={27} aria-hidden="true" />
                    <span className="absolute -top-2.5 -end-2.5 grid h-7 w-7 place-items-center rounded-full bg-ink font-display text-[11px] font-extrabold text-paper shadow">
                      {step.number}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-ink">{step.title}</h3>
                  <p className="mx-auto mt-3 max-w-xs text-sm leading-7 text-ink-500 lg:mx-0">{step.description}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ================= BENEFITS ================= */}
      <section className="relative overflow-hidden py-20 sm:py-28">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-2 lg:gap-20">
          <Reveal variant="start">
            <span className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/10 px-4 py-2 text-sm font-semibold text-accent-dark dark:text-accent-light"><Zap size={15} /> تجربة عمل منظمة</span>
            <h2 className="mt-6 font-display text-3xl font-bold leading-tight text-ink sm:text-4xl">وقت أقل في المهام المتكررة،<span className="block text-accent">وتركيز أكبر على التعليم</span></h2>
            <p className="mt-5 text-base leading-8 text-ink-500">اجمع المهام التعليمية الأساسية في مكان واحد، وسهّل على فريقك الوصول إلى المعلومات ومتابعة ما يحدث داخل المؤسسة.</p>
            <ul className="mt-8 space-y-4">
              {["تنظيم الامتحانات والأسئلة.", "إدارة الطلاب والمعلمين والمجموعات.", "تجميع المحتوى التعليمي.", "متابعة النتائج والتقارير المتاحة."].map((item) => (
                <li key={item} className="group flex items-start gap-3 text-sm font-medium text-ink-600">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success/10 text-success transition-transform duration-300 group-hover:scale-125"><Check size={13} /></span>
                  {item}
                </li>
              ))}
            </ul>
            <Link href="/request-demo" className="group mt-9 inline-flex items-center gap-2 font-bold text-accent-dark transition-colors hover:text-accent dark:text-accent-light">
              تعرف على المنصة
              <ArrowUpLeft size={18} className="transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </Reveal>

          <Reveal variant="end" delay={150}>
            <div className="relative">
              <div className="lp-glow absolute inset-0 -z-10 rounded-full bg-accent/10 blur-3xl" aria-hidden="true" />
              <div className="rounded-3xl border border-line bg-paper-elevated p-5 shadow-card-hover transition-transform duration-500 hover:-rotate-[0.6deg] sm:p-8">
                <div className="mb-7 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-ink">مساحة عمل تعليمية</p>
                    <p className="mt-1 text-xs text-ink-400">تنظيم الأدوات والمهام</p>
                  </div>
                  <div className="lp-float grid h-11 w-11 place-items-center rounded-xl bg-accent/10 text-accent"><Layers3 size={22} /></div>
                </div>
                <div className="space-y-3">
                  {[
                    { icon: Users, title: "المستخدمون", desc: "الطلاب والمعلمون والمجموعات", w: "86%" },
                    { icon: ClipboardList, title: "الامتحانات", desc: "إعداد الأسئلة وتنظيم الاختبارات", w: "72%" },
                    { icon: BookOpen, title: "المحتوى التعليمي", desc: "الملفات والمواد والروابط", w: "64%" },
                    { icon: BarChart3, title: "متابعة الأداء", desc: "النتائج والتقارير", w: "92%" },
                  ].map((item) => (
                    <div key={item.title} className="group flex items-center gap-4 rounded-xl border border-line bg-paper-muted/60 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:bg-paper-muted">
                      <div className="lp-wiggle flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-paper-elevated text-accent shadow-sm"><item.icon size={19} /></div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-ink">{item.title}</p>
                        <p className="mt-1 text-xs text-ink-400">{item.desc}</p>
                        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-line/60" aria-hidden="true">
                          <div className="lp-bar h-full rounded-full bg-gradient-to-l from-accent to-amber-300" style={{ "--lp-w": item.w } as CSSProperties} />
                        </div>
                      </div>
                      <CheckCircle2 size={17} className="shrink-0 text-success transition-transform duration-300 group-hover:scale-125" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ================= PRICING (live plans from the API) ================= */}
      <Reveal>
        <PricingSection />
      </Reveal>

      {/* ================= FAQ ================= */}
      <section id="faq" className="scroll-mt-24 py-20 sm:py-28">
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          <SectionHeading eyebrow="الأسئلة الشائعة" title="هل لديك أسئلة؟" description="إجابات مختصرة عن بعض الأسئلة الأساسية حول المنصة وإمكانياتها." />
          <div className="space-y-3">
            {faqs.map((faq, index) => (
              <Reveal key={faq.question} delay={index * 80}>
                <details className="group rounded-xl border border-line bg-paper-elevated transition-all duration-300 open:border-accent/30 open:shadow-card hover:border-accent/30" open={index === 0}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 font-semibold text-ink marker:hidden sm:p-6 [&::-webkit-details-marker]:hidden">
                    <span className="text-sm leading-7 sm:text-base">{faq.question}</span>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-paper-muted text-ink-500 transition-all duration-300 group-open:rotate-180 group-open:bg-accent group-open:text-white"><ChevronDown size={17} /></span>
                  </summary>
                  <div className="border-t border-line px-5 pb-5 pt-4 text-sm leading-8 text-ink-500 sm:px-6 sm:pb-6">{faq.answer}</div>
                </details>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ================= FINAL CTA — the chalkboard ================= */}
      <section className="px-5 pb-20 sm:px-8 sm:pb-28">
        <Reveal variant="zoom">
          <div className="relative mx-auto max-w-7xl overflow-hidden rounded-3xl border-[12px] border-[#b98a54] bg-[#102a43] px-6 py-16 text-center text-white shadow-card-hover dark:border-[#7a5b36] sm:px-12 sm:py-20">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.22),transparent_65%)]" aria-hidden="true" />
            {/* chalk doodles */}
            <div className="pointer-events-none absolute inset-0 text-white/15" aria-hidden="true">
              <BookOpen size={44} className="lp-float absolute start-[6%] top-10 -rotate-12" />
              <Pencil size={36} className="lp-float-delay absolute end-[7%] top-14 rotate-12" />
              <Calculator size={40} className="lp-float-slow absolute bottom-10 start-[9%] rotate-6" />
              <Ruler size={40} className="lp-float absolute bottom-12 end-[6%] -rotate-6" />
              <span className="absolute start-[16%] bottom-16 hidden font-mono text-lg sm:block" dir="ltr">٣ × ٤ = ١٢</span>
              <span className="absolute end-[15%] top-24 hidden font-mono text-lg sm:block" dir="ltr">٧ + ٨ = ١٥</span>
            </div>
            <div className="relative mx-auto max-w-2xl">
              <div className="lp-bob mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300"><GraduationCap size={29} /></div>
              <h2 className="mt-7 font-display text-3xl font-bold leading-tight sm:text-4xl md:text-5xl">جاهز لتنظيم مؤسستك التعليمية؟</h2>
              <p className="mt-5 text-base leading-8 text-slate-300 sm:text-lg">تعرّف على المنصة وناقش احتياجاتك، واكتشف كيف يمكن لأدواتها أن تساعدك في إدارة العمل التعليمي.</p>
              <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link href="/request-demo" className="group lp-shine inline-flex min-h-14 items-center justify-center gap-3 rounded-xl bg-amber-400 px-8 py-4 font-bold text-slate-950 transition-all hover:-translate-y-0.5 hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                  تواصل للاشتراك
                  <ArrowLeft size={19} className="transition-transform group-hover:-translate-x-1" aria-hidden="true" />
                </Link>
                <Link href="/request-demo" className="inline-flex min-h-14 items-center justify-center gap-2 rounded-xl border border-white/30 px-8 py-4 font-bold text-white transition-all hover:-translate-y-0.5 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                  <Play size={17} aria-hidden="true" />
                  اطلب عرضًا توضيحيًا
                </Link>
              </div>
            </div>
            {/* chalk tray */}
            <div className="absolute bottom-3 start-1/2 flex -translate-x-1/2 gap-3" aria-hidden="true">
              <span className="h-2.5 w-14 rounded-full bg-white/80" />
              <span className="h-2.5 w-8 rounded-full bg-amber-200/90" />
            </div>
          </div>
        </Reveal>
      </section>

      <LandingFooter />
    </main>
  );
}
