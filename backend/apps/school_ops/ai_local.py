"""Provider-agnostic AI question generation — LOCAL TRIAL mode.

No external provider is called and no data leaves the platform. This
deterministic generator turns teacher-chosen lesson text into draft
questions (definition/cloze/short-answer) for the human review queue.
When Omar approves a paid provider, implement the same
`generate_draft_questions(text, count, difficulty)` signature behind a
provider adapter; callers, limits and the review queue stay unchanged.
"""

import re

_SENTENCE = re.compile(r"[^.!؟?\n]{25,300}[.!؟?]?")
_WORD = re.compile(r"[\w\u0600-\u06FF]{4,}")


def _sentences(text: str) -> list[str]:
    out, seen = [], set()
    for raw in _SENTENCE.findall(text or ""):
        s = " ".join(raw.split()).strip(" .")
        key = s.lower()
        if len(s) >= 25 and key not in seen:
            seen.add(key)
            out.append(s)
    return out


def _keyword(sentence: str) -> str:
    words = _WORD.findall(sentence)
    return max(words, key=len) if words else ""


def generate_draft_questions(text: str, count: int = 5, difficulty: str = "MEDIUM") -> list[dict]:
    sentences = _sentences(text)
    drafts: list[dict] = []
    for i, sentence in enumerate(sentences):
        if len(drafts) >= count:
            break
        kw = _keyword(sentence)
        if not kw:
            continue
        kind = i % 3
        if kind == 0:
            drafts.append({
                "text": f"أكمل: {sentence.replace(kw, '______', 1)}",
                "question_type": "SHORT_ANSWER",
                "difficulty": difficulty,
                "accepted_answers": [kw],
                "options": [],
                "explanation": f"من نص الدرس: {sentence}",
            })
        elif kind == 1:
            drafts.append({
                "text": f"اشرح باختصار الفكرة التالية من الدرس: «{sentence}»",
                "question_type": "ESSAY",
                "difficulty": difficulty,
                "accepted_answers": [],
                "options": [],
                "explanation": "سؤال مقالي — يصححه المعلم يدويًا بناءً على نص الدرس.",
            })
        else:
            distractors = []
            for other in sentences:
                w = _keyword(other)
                if w and w != kw and w not in distractors:
                    distractors.append(w)
                if len(distractors) == 3:
                    break
            if len(distractors) < 3:
                continue
            options = [{"text": kw, "is_correct": True}] + [
                {"text": d, "is_correct": False} for d in distractors
            ]
            # deterministic rotation so the correct answer is not always first
            rot = (i // 3 + 1) % len(options)
            options = options[rot:] + options[:rot]
            drafts.append({
                "text": f"أكمل بالاختيار الصحيح: {sentence.replace(kw, '______', 1)}",
                "question_type": "MCQ",
                "difficulty": difficulty,
                "accepted_answers": [],
                "options": options,
                "explanation": f"من نص الدرس: {sentence}",
            })
    return drafts
