import Link from "next/link";
import { WifiOff } from "lucide-react";

export default function OfflinePage() {
  return (
    <main className="grid min-h-screen place-items-center bg-paper px-6 text-center text-ink">
      <div>
        <WifiOff className="mx-auto text-ink-400" size={44} />
        <h1 className="mt-4 font-display text-2xl font-bold">لا يوجد اتصال بالإنترنت</h1>
        <p className="mt-2 leading-7 text-ink-500">بيانات مدرستك محفوظة على المنصة. تحقق من الاتصال ثم حاول مرة أخرى.</p>
        <Link href="/" className="mt-6 inline-flex min-h-12 items-center rounded-2xl bg-ink px-7 font-bold text-paper">إعادة المحاولة</Link>
      </div>
    </main>
  );
}
