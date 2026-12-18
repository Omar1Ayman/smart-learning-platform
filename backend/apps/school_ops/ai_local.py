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


def _draft(kind, sentence, sentences, difficulty, variant):
    kw = _keyword(sentence) or "المفهوم"
    if kind == 0:
        return {"text": f"أكمل: {sentence.replace(kw, '______', 1)}",
                "question_type": "SHORT_ANSWER", "difficulty": difficulty,
                "accepted_answers": [kw], "options": [],
                "explanation": f"من نص الدرس: {sentence}"}
    if kind == 1:
        return {"text": f"اشرح باختصار الفكرة التالية من الدرس: «{sentence}»",
                "question_type": "ESSAY", "difficulty": difficulty,
                "accepted_answers": [], "options": [],
                "explanation": "سؤال مقالي — يصححه المعلم يدويًا بناءً على نص الدرس."}
    if kind == 2:
        distractors = []
        for other in sentences:
            w = _keyword(other)
            if w and w != kw and w not in distractors:
                distractors.append(w)
            if len(distractors) == 3:
                break
        # Pad with other long words from the same sentence if needed.
        for w in _WORD.findall(sentence):
            if len(distractors) == 3:
                break
            if w != kw and w not in distractors:
                distractors.append(w)
        if len(distractors) == 3:
            options = [{"text": kw, "is_correct": True}] + [
                {"text": d, "is_correct": False} for d in distractors]
            rot = (variant + 1) % len(options)
            options = options[rot:] + options[:rot]
            return {"text": f"أكمل بالاختيار الصحيح: {sentence.replace(kw, '______', 1)}",
                    "question_type": "MCQ", "difficulty": difficulty,
                    "accepted_answers": [], "options": options,
                    "explanation": f"من نص الدرس: {sentence}"}
        kind = 3
    if kind == 3:
        return {"text": f"صح أم خطأ: {sentence}",
                "question_type": "TRUE_FALSE", "difficulty": difficulty,
                "accepted_answers": [],
                "options": [{"text": "صح", "is_correct": True},
                            {"text": "خطأ", "is_correct": False}],
                "explanation": f"العبارة وردت في نص الدرس: {sentence}"}
    if kind == 4:
        return {"text": f"ما المقصود بـ«{kw}» كما ورد في الدرس؟ اذكر تعريفًا من النص.",
                "question_type": "SHORT_ANSWER", "difficulty": difficulty,
                "accepted_answers": [kw], "options": [],
                "explanation": f"من نص الدرس: {sentence}"}
    return {"text": f"اذكر مثالًا من حياتك يوضح الفكرة التالية: «{sentence}»",
            "question_type": "ESSAY", "difficulty": difficulty,
            "accepted_answers": [], "options": [],
            "explanation": "سؤال مقالي — يصححه المعلم يدويًا بناءً على نص الدرس."}


def generate_draft_questions(text: str, count: int = 5, difficulty: str = "MEDIUM") -> list[dict]:
    """Exactly `count` drafts (count<=0 -> []), cycling sentences and
    question kinds so a short lesson still yields the requested number
    instead of silently returning fewer."""
    try:
        count = int(count)
    except (TypeError, ValueError):
        count = 5
    if count <= 0:
        return []
    sentences = _sentences(text)
    if not sentences:
        cleaned = " ".join((text or "").split()).strip()
        if not cleaned:
            return []
        sentences = [cleaned[:300]]
    drafts, seen = [], set()
    i = 0
    while len(drafts) < count:
        sentence = sentences[i % len(sentences)]
        kind = i % 6
        draft = _draft(kind, sentence, sentences, difficulty, i)
        if draft["text"] in seen:
            # Same sentence+kind on a later cycle: vary the prompt so the
            # teacher does not get literal duplicates.
            draft = dict(draft)
            draft["text"] = f"{draft['text']} (من زاوية أخرى {len(drafts) + 1})"
        seen.add(draft["text"])
        drafts.append(draft)
        i += 1
    return drafts
