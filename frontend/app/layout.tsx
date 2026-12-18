import type { Metadata, Viewport } from "next";
import { Cairo, IBM_Plex_Sans_Arabic } from "next/font/google";

const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-arabic",
  display: "swap",
});
const cairo = Cairo({
  subsets: ["arabic"],
  weight: ["600", "700", "800"],
  variable: "--font-kufi",
  display: "swap",
});
import "./globals.css";
import { PwaRegister } from "@/components/layout/PwaRegister";
import { CommandPalette } from "@/components/ui/CommandPalette";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: { default: "منصة التعلم الذكية", template: "%s | منصة التعلم الذكية" },
  description: "منصة عربية للمدارس والمراكز التعليمية: امتحانات وحضور وجدول ورسوم وإعلانات.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "التعلم الذكية" },
  icons: { apple: "/icons/180" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0e7c86" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1322" },
  ],
};

/**
 * Runs synchronously in <head> before paint. Reads localStorage's `theme`
 * and applies `.dark` class + `data-theme` attribute to <html>.
 *
 * suppressHydrationWarning on <html> tells React to ignore attribute
 * mismatches on this element (the theme script intentionally adds
 * `data-theme` before hydration).
 */
const THEME_SCRIPT = `
(function(){
  try {
    var stored = localStorage.getItem('theme');
    var sys = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var resolved = stored === 'dark' ? 'dark'
      : stored === 'light' ? 'light'
      : (sys ? 'dark' : 'light');
    if (resolved === 'dark') document.documentElement.classList.add('dark');
    document.documentElement.setAttribute('data-theme', resolved);
  } catch(e){}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning className={`${plexArabic.variable} ${cairo.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:inset-x-4 focus:top-20 focus:z-[100] focus:mx-auto focus:w-fit focus:rounded-full focus:bg-paper-elevated focus:px-5 focus:py-3 focus:font-bold focus:text-ink focus:shadow-xl focus:outline-none focus:ring-2 focus:ring-accent"
        >
          تخطَّ إلى المحتوى الرئيسي
        </a>
        <Providers>
          <PwaRegister />
          {children}
          <CommandPalette />
        </Providers>
      </body>
    </html>
  );
}