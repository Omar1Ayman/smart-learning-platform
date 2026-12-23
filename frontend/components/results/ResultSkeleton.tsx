import { Skeleton } from "@/components/ui/Skeleton";

/** Result-shaped loading placeholder: score card, answer cards, next
 * steps — same layout as /results/[attemptId] so nothing jumps. */
export function ResultSkeleton() {
  return (
    <div
      className="mx-auto flex max-w-2xl flex-col gap-6"
      aria-busy="true"
      aria-label="جارٍ تحميل النتيجة"
    >
      <div className="card flex flex-col items-center p-6">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="mt-2 h-4 w-24" />
        <Skeleton className="mt-6 h-4 w-16" />
        <Skeleton className="mt-2 h-14 w-32" />
        <Skeleton className="mt-2 h-4 w-28" />
        <Skeleton className="mt-4 h-7 w-20 rounded-full" />
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="card p-5">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="mt-3 h-4 w-1/2" />
          <Skeleton className="mt-3 h-4 w-2/3" />
        </div>
      ))}
      <div className="card p-5">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="mt-4 h-11 w-full" />
        <Skeleton className="mt-2 h-11 w-full" />
      </div>
    </div>
  );
}
