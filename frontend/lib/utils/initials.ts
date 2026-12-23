const ZWNJ = "\u200C";

// Arabic combining marks (tanwin, harakat, shadda…), superscript alef and
// tatweel — never a sensible avatar initial on their own.
const MARKS = /[\u064B-\u065F\u0670\u0640]/g;
// Hamza-bearing / variant letters folded to their base letter so إياد,
// أحمد, آدم all show «ا» instead of a stray hamza glyph («!»-like).
const FOLD: Record<string, string> = {
  "إ": "ا", "أ": "ا", "آ": "ا", "ٱ": "ا", "ؤ": "و", "ئ": "ي", "ء": "ا",
};

function firstLetter(part: string): string {
  const cleaned = part.replace(MARKS, "").replace(/[^\p{L}\p{N}]/gu, "");
  const ch = [...cleaned][0] ?? "";
  return (FOLD[ch] ?? ch).toUpperCase();
}

/** Avatar initials from a display name. Returns "" when the name has no
 * usable letter (callers render a fallback icon instead of «؟»/«!»). */
export function initialsFromName(name: string): string {
  const parts = (name ?? "").split(/\s+/).filter(Boolean);
  const letters = parts.map(firstLetter).filter(Boolean);
  if (letters.length === 0) return "";
  if (letters.length === 1) return letters[0];
  return letters[0] + ZWNJ + letters[letters.length - 1];
}
