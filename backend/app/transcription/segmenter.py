from __future__ import annotations

import json
from typing import Any

from google import genai
from google.genai import types


class SegmentationError(RuntimeError):
    pass


def _extract_json_object(text: str) -> str:
    if not text:
        raise SegmentationError("Empty response")
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise SegmentationError(f"No JSON object found: {text[:500]}")
    return text[start : end + 1]


def _normalize_spacing(s: str) -> str:
    for old, new in {" ,": ",", " .": ".", " !": "!", " ?": "?", " :": ":", " ;": ";"}.items():
        s = s.replace(old, new)
    return " ".join(s.split())


def segment_words_fallback(
    words: list[dict[str, Any]],
    *,
    min_words: int = 5,
    max_words: int = 10,
    max_gap_ms: int = 700,
) -> list[dict]:
    """Deterministic fallback segmentation when AI fails."""
    segments: list[dict] = []
    current: list[dict[str, Any]] = []
    current_start: int | None = None
    prev_end: int | None = None
    prev_speaker: str | None = None

    def flush():
        nonlocal current, current_start, prev_end, prev_speaker
        if not current or current_start is None:
            current, current_start = [], None
            return
        text = _normalize_spacing(" ".join(str(w.get("text", "")).strip() for w in current))
        if text:
            segments.append({"text": text, "start": current_start, "end": int(current[-1].get("end", current_start))})
        current, current_start, prev_end, prev_speaker = [], None, None, None

    for w in words or []:
        w_text = str(w.get("text") or "").strip()
        if not w_text:
            continue

        w_start = int(w.get("start") or 0)
        w_end = int(w.get("end") or w_start)
        w_speaker = w.get("speaker")

        # Split on gaps or speaker changes
        if current and prev_end is not None:
            gap = w_start - prev_end
            if gap > max_gap_ms and len(current) >= 2:
                flush()
            elif prev_speaker and w_speaker and w_speaker != prev_speaker and len(current) >= 2:
                flush()

        if not current:
            current_start = w_start

        current.append({"text": w_text, "start": w_start, "end": w_end, "speaker": w_speaker})
        prev_end = w_end
        prev_speaker = w_speaker

        # Split on length or punctuation
        if len(current) >= max_words:
            flush()
        elif len(current) >= min_words and w_text.endswith((".", "!", "?")):
            flush()

    flush()
    return segments


def segment_words_with_gemini(
    api_key: str,
    transcript_id: str,
    words: list[dict],
    *,
    model: str = "gemini-flash-lite-latest",
) -> list[dict]:
    """Use Gemini to intelligently segment words into subtitle phrases."""
    client = genai.Client(api_key=api_key)

    prompt = (
        "You are a precise data processing assistant. "
        "Re-segment the provided transcript words into short, natural phrases "
        "(approx. 5-10 words max) and output STRICT JSON only.\n\n"
        "Rules:\n"
        "1) Analyze the `words` array.\n"
        "2) Group into short logical segments.\n"
        "3) For each segment: `text`, `start` (first word start), `end` (last word end).\n"
        "4) Output ONLY valid JSON with schema: {\"segments\":[{\"text\":...,\"start\":...,\"end\":...}]}\n\n"
        "Source JSON:\n"
    )
    source = {"id": transcript_id, "words": words}

    resp = client.models.generate_content(
        model=model,
        contents=[types.Content(role="user", parts=[types.Part.from_text(text=prompt + json.dumps(source, ensure_ascii=False))])],
        config=types.GenerateContentConfig(),
    )

    raw_text = getattr(resp, "text", None) or ""

    try:
        obj = json.loads(_extract_json_object(raw_text))
        segments = obj.get("segments")
        if not isinstance(segments, list):
            raise SegmentationError("Missing segments list")

        cleaned = []
        for seg in segments:
            if isinstance(seg, dict) and all(k in seg for k in ("text", "start", "end")):
                cleaned.append({"text": str(seg["text"]), "start": int(seg["start"]), "end": int(seg["end"])})

        if not cleaned:
            raise SegmentationError("No valid segments")

        return cleaned

    except Exception:
        # Fallback to deterministic segmentation
        return segment_words_fallback(words)
