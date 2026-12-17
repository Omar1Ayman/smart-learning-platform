// Notebook-style colour per assessment type: the left edge of a card is coloured
// like the cover of an exercise book, so teachers and students spot types at a glance.
const MAP: Record<string, string> = {
  QUIZ: "border-s-sky-500",
  PRACTICE: "border-s-emerald-500",
  ASSIGNMENT: "border-s-teal-500",
  MONTHLY_EXAM: "border-s-amber-500",
  MIDTERM: "border-s-orange-500",
  HALF_YEAR_EXAM: "border-s-orange-500",
  END_OF_TERM: "border-s-violet-500",
  FINAL: "border-s-red-500",
  END_OF_YEAR: "border-s-red-500",
  MOCK_EXAM: "border-s-pink-500",
};
export function typeEdge(type: string): string {
  return `border-s-4 ${MAP[type] ?? "border-s-ink-300"}`;
}
