"use client";
import { isolateCode, formatNumber } from "@/lib/utils/numbers";

import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/auth/store";
import Link from "next/link";
import { getParentGaps } from "@/lib/api/dashboard";

/** Students nobody can notify: no linked parent. Hidden when there are no gaps. */
export function ParentGapsCard() {
  const userId = useAuthStore((s) => s.user?.id);
  const { data } = useQuery({ queryKey: ["dashboard", userId, "parent-gaps"], queryFn: getParentGaps });
  if (!data) return null;
  const spare = data.parents_without_child.length;
  if (data.students_without_parent_count === 0 && spare === 0) return null;

  return (
    <section className="card p-5" aria-labelledby="gaps-title">
      <h2 id="gaps-title" className="font-display text-base font-bold text-ink">
        طلاب بلا ولي أمر مرتبط
      </h2>
      <p className="mt-1 text-xs text-ink-400">
        {formatNumber(data.students_without_parent_count)} طالب لا يمكن إبلاغ أحد عنهم.
        {spare > 0 ? ` و${spare} حساب ولي أمر بلا أبناء.` : ""}
      </p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {data.students_without_parent.slice(0, 12).map((s) => (
          <li key={s.student_id}>
            <Link
              href={`/students/${s.student_id}`}
              className="inline-block rounded-full bg-paper-muted px-3 py-1 text-sm text-ink-700 hover:underline"
            >
              {s.name}
              {s.group_name ? ` · ${isolateCode(s.group_name)}` : ""}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
