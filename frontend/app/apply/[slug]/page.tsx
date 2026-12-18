"use client";

import { useMutation } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { apiMessage } from "@/lib/api/campus";
import { admissionStatus, applyAdmission } from "@/lib/api/phase2";

export default function ApplyPage() {
  const params = useParams();
  const slug = String(params?.slug ?? "");
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");
  const [f, setF] = useState({
    student_name: "", guardian_name: "", guardian_phone: "",
    guardian_email: "", notes: "",
  });
  const [track, setTrack] = useState({ code: "", phone: "" });
  const [trackResult, setTrackResult] = useState("");

  const apply = useMutation({
    mutationFn: () => applyAdmission(slug, f),
    onSuccess: (d) => {
      setErr("");
      setDone(`تم استلام طلب الالتحاق. رقم المتابعة: ${d.tracking_code} — احتفظ به لمتابعة حالة الطلب.`);
    },
    onError: (e) => setErr(apiMessage(e, "تعذّر إرسال الطلب. تأكد من البيانات وحاول مرة أخرى.")),
  });
  const check = useMutation({
    mutationFn: () => admissionStatus(track.code.trim(), track.phone.trim()),
    onSuccess: (d) => {
      setErr("");
      setTrackResult(`${d.school} — طلب ${d.student_name}: ${d.status_label}`);
    },
    onError: (e) => setErr(apiMessage(e, "لم يُعثر على طلب بهذه البيانات.")),
  });

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-bold">طلب التحاق</h1>
      <p className="mt-1 text-sm text-ink-500">
        املأ بيانات الطالب وولي الأمر، وستتواصل معك إدارة المدرسة بعد مراجعة الطلب.
      </p>
      {err && <div className="mt-4 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{err}</div>}
      {done && <div className="mt-4 rounded-xl border border-success/30 bg-success/10 p-3 text-sm">{done}</div>}

      <form className="mt-6 grid gap-3 rounded-xl border border-line bg-paper-elevated p-4 sm:grid-cols-2"
        onSubmit={(e) => { e.preventDefault(); apply.mutate(); }}>
        <Input label="اسم الطالب" required value={f.student_name}
          onChange={(e) => setF({ ...f, student_name: e.target.value })} />
        <Input label="اسم ولي الأمر" required value={f.guardian_name}
          onChange={(e) => setF({ ...f, guardian_name: e.target.value })} />
        <Input label="رقم هاتف ولي الأمر" required value={f.guardian_phone}
          onChange={(e) => setF({ ...f, guardian_phone: e.target.value })} />
        <Input label="البريد الإلكتروني (اختياري)" type="email" value={f.guardian_email}
          onChange={(e) => setF({ ...f, guardian_email: e.target.value })} />
        <Input label="ملاحظات (الصف المطلوب، أي تفاصيل)" value={f.notes}
          onChange={(e) => setF({ ...f, notes: e.target.value })} />
        <div className="flex items-end">
          <Button type="submit" disabled={apply.isPending || !f.student_name.trim() || !f.guardian_name.trim() || f.guardian_phone.trim().length < 7}>
            إرسال طلب الالتحاق
          </Button>
        </div>
      </form>

      <section className="mt-6 rounded-xl border border-line bg-paper-elevated p-4">
        <h2 className="font-bold">متابعة طلب سابق</h2>
        <form className="mt-3 grid gap-3 sm:grid-cols-3"
          onSubmit={(e) => { e.preventDefault(); check.mutate(); }}>
          <Input label="رقم المتابعة" value={track.code}
            onChange={(e) => setTrack({ ...track, code: e.target.value })} />
          <Input label="رقم هاتف ولي الأمر" value={track.phone}
            onChange={(e) => setTrack({ ...track, phone: e.target.value })} />
          <div className="flex items-end">
            <Button type="submit" variant="secondary" disabled={check.isPending || !track.code.trim() || !track.phone.trim()}>
              عرض الحالة
            </Button>
          </div>
        </form>
        {trackResult && <p className="mt-3 text-sm font-bold">{trackResult}</p>}
      </section>
    </main>
  );
}
