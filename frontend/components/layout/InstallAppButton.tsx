"use client";
import { useEffect, useState } from "react";
import { Download } from "lucide-react";

interface InstallEvent extends Event { prompt: () => Promise<void> }
export function InstallAppButton() {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  useEffect(() => {
    const handler = (e: Event) => { e.preventDefault(); setEvent(e as InstallEvent); };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);
  if (!event) return null;
  return <button onClick={() => void event.prompt()} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-paper-elevated px-4 text-sm font-bold active:scale-[.98]"><Download size={16} /> ثبّت المنصة كتطبيق على جوالك</button>;
}
