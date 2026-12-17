"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  getPublicSiteConfig,
  updatePublicSiteConfig,
  type PublicSiteConfig,
} from "@/lib/api/publicSite";
import { toastError, toastSuccess } from "@/lib/utils/toast";

/** Owner/admin: choose what the school shows on its public page (/s/<slug>). */
export function PublicSiteEditor() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["public-site"], queryFn: getPublicSiteConfig });
  const [f, setF] = useState<PublicSiteConfig | null>(null);
  useEffect(() => {
    if (data) setF(data);
  }, [data]);

  const save = useMutation({
    mutationFn: () => {
      if (!f) throw new Error("no form");
      const { slug: _slug, ...rest } = f;
      void _slug;
      return updatePublicSiteConfig(rest);
    },
    onSuccess: () => {
      toastSuccess("تم حفظ صفحة المدرسة العامة.");
      qc.invalidateQueries({ queryKey: ["public-site"] });
    },
    onError: (e) => toastError(e, "تعذّر الحفظ. تأكد من الحقول (أقصى 6 إعلانات و8 أفراد)."),
  });

  if (!f) return null;
  const set = (p: Partial<PublicSiteConfig>) => setF({ ...f, ...p });

  return (
    <section id="public-site" className="card scroll-mt-24 p-6 lg:col-span-2">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-ink">صفحة المدرسة العامة</h2>
          <p className="mt-1 text-sm text-ink-500">
            صفحة يراها أي زائر قبل تسجيل الدخول، باسم المدرسة وألوانها. لا يظهر شيء قبل تفعيلها، ولا تُنشر أسماء المعلمين إلا ما تكتبه هنا.
          </p>
        </div>
        {f.enabled && (
          <Link href={`/s/${f.slug}`} target="_blank" className="text-sm font-bold text-accent-dark underline">
            فتح الصفحة ↗
          </Link>
        )}
      </div>
      <label className="mb-4 flex items-center gap-2 text-sm font-semibold text-ink">
        <input type="checkbox" checked={f.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
        تفعيل الصفحة العامة
      </label>
      <div className="grid gap-4 md:grid-cols-2">
        <Input label="شعار قصير (سطر واحد)" value={f.tagline} maxLength={140} onChange={(e) => set({ tagline: e.target.value })} />
        <Input label="الهاتف" value={f.phone} maxLength={30} onChange={(e) => set({ phone: e.target.value })} />
        <Input label="العنوان" value={f.address} maxLength={200} onChange={(e) => set({ address: e.target.value })} />
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink">
          <input type="checkbox" checked={f.show_classes} onChange={(e) => set({ show_classes: e.target.checked })} />
          عرض أسماء الصفوف الدراسية
        </label>
      </div>
      <label className="mt-4 block text-sm font-semibold text-ink">
        نبذة عن المدرسة
        <textarea className="mt-1 w-full rounded-lg border border-line bg-transparent p-2 text-sm" rows={3} maxLength={800} value={f.about} onChange={(e) => set({ about: e.target.value })} />
      </label>

      <h3 className="mt-5 text-sm font-bold text-ink">لوحة الإعلانات (حتى 6)</h3>
      {f.announcements.map((a, i) => (
        <div key={i} className="mt-2 grid gap-2 md:grid-cols-[1fr_1fr_auto]">
          <Input label="العنوان" value={a.title} maxLength={80} onChange={(e) => set({ announcements: f.announcements.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)) })} />
          <Input label="التفاصيل" value={a.detail} maxLength={160} onChange={(e) => set({ announcements: f.announcements.map((x, k) => (k === i ? { ...x, detail: e.target.value } : x)) })} />
          <Button variant="secondary" size="sm" className="self-end" onClick={() => set({ announcements: f.announcements.filter((_, k) => k !== i) })}>حذف</Button>
        </div>
      ))}
      {f.announcements.length < 6 && (
        <Button variant="secondary" size="sm" className="mt-2" onClick={() => set({ announcements: [...f.announcements, { title: "", detail: "" }] })}>+ إعلان</Button>
      )}

      <h3 className="mt-5 text-sm font-bold text-ink">فريق المدرسة المعروض (حتى 8، بموافقة أصحابها)</h3>
      {f.staff.map((s, i) => (
        <div key={i} className="mt-2 grid gap-2 md:grid-cols-[1fr_1fr_auto]">
          <Input label="الاسم" value={s.name} maxLength={80} onChange={(e) => set({ staff: f.staff.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })} />
          <Input label="المنصب / المادة" value={s.role} maxLength={80} onChange={(e) => set({ staff: f.staff.map((x, k) => (k === i ? { ...x, role: e.target.value } : x)) })} />
          <Button variant="secondary" size="sm" className="self-end" onClick={() => set({ staff: f.staff.filter((_, k) => k !== i) })}>حذف</Button>
        </div>
      ))}
      {f.staff.length < 8 && (
        <Button variant="secondary" size="sm" className="mt-2" onClick={() => set({ staff: [...f.staff, { name: "", role: "" }] })}>+ فرد</Button>
      )}

      <div className="mt-6">
        <Button onClick={() => save.mutate()} disabled={save.isPending}>حفظ الصفحة العامة</Button>
      </div>
    </section>
  );
}
