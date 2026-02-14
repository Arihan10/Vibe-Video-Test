from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any, Dict, List

from google import genai
from google.genai import types


@dataclass(frozen=True)
class GeminiSegmentsResult:
    segments: list[dict]
    raw_text: str


class GeminiError(RuntimeError):
    pass


def _extract_json_object(text: str) -> str:
    """
    Best-effort extraction of the first JSON object from a model response.
    """
    if not text:
        raise GeminiError("Empty Gemini response")
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise GeminiError(f"Gemini response did not contain JSON object: {text[:2000]}")
    return text[start : end + 1]


def _normalize_spacing(s: str) -> str:
    # Basic subtitle-friendly spacing fixes.
    replacements = {
        " ,": ",",
        " .": ".",
        " !": "!",
        " ?": "?",
        " :": ":",
        " ;": ";",
    }
    for a, b in replacements.items():
        s = s.replace(a, b)
    return " ".join(s.split())


def fallback_segment_words(
    words: List[Dict[str, Any]],
    *,
    min_words: int = 5,
    max_words: int = 10,
    max_gap_ms: int = 700,
) -> list[dict]:
    segments: list[dict] = []
    cur: list[Dict[str, Any]] = []
    cur_start: int | None = None
    prev_end: int | None = None
    prev_speaker: str | None = None

    def flush():
        nonlocal cur, cur_start, prev_end, prev_speaker
        if not cur or cur_start is None:
            cur = []
            cur_start = None
            return
        cur_end = int(cur[-1].get("end") or cur_start)
        text = _normalize_spacing(" ".join(str(w.get("text", "")).strip() for w in cur).strip())
        if text:
            segments.append({"text": text, "start": int(cur_start), "end": cur_end})
        cur = []
        cur_start = None
        prev_end = None
        prev_speaker = None

    for w in words or []:
        w_text = str(w.get("text") or "").strip()
        if not w_text:
            continue
        w_start = int(w.get("start") or 0)
        w_end = int(w.get("end") or w_start)
        w_speaker = w.get("speaker")

        # Split on big gaps / speaker changes once we have a little context.
        if cur and prev_end is not None:
            gap = w_start - prev_end
            if gap > max_gap_ms and len(cur) >= 2:
                flush()
            elif prev_speaker is not None and w_speaker is not None and w_speaker != prev_speaker and len(cur) >= 2:
                flush()

        if not cur:
            cur_start = w_start

        cur.append({"text": w_text, "start": w_start, "end": w_end, "speaker": w_speaker})
        prev_end = w_end
        prev_speaker = w_speaker

        # Split on punctuation or length.
        if len(cur) >= max_words:
            flush()
        elif len(cur) >= min_words and w_text.endswith((".", "!", "?")):
            flush()

    flush()
    return segments


class GeminiClient:
    def __init__(self, api_key: str, *, model: str = "gemini-flash-lite-latest") -> None:
        self._client = genai.Client(api_key=api_key)
        self._model = model

    def segment_words(self, *, transcript_id: str, words: list[dict]) -> GeminiSegmentsResult:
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

        contents = [
            types.Content(
                role="user",
                parts=[
                    types.Part.from_text(text=prompt + json.dumps(source, ensure_ascii=False)),
                ],
            )
        ]

        # NOTE: `google-genai`'s ThinkingConfig schema changes across versions.
        # Some releases reject `thinking_budget`; keeping config minimal avoids 500s.
        config = types.GenerateContentConfig()

        resp = self._client.models.generate_content(
            model=self._model,
            contents=contents,
            config=config,
        )

        raw_text = getattr(resp, "text", None) or ""
        try:
            obj = json.loads(_extract_json_object(raw_text))
            segments = obj.get("segments")
            if not isinstance(segments, list):
                raise GeminiError("Gemini JSON missing `segments` list")
            # Minimal shape validation
            cleaned: list[dict] = []
            for seg in segments:
                if not isinstance(seg, dict):
                    continue
                if "text" not in seg or "start" not in seg or "end" not in seg:
                    continue
                cleaned.append(
                    {
                        "text": str(seg["text"]),
                        "start": int(seg["start"]),
                        "end": int(seg["end"]),
                    }
                )
            if not cleaned:
                raise GeminiError("Gemini returned empty/invalid segments")
            return GeminiSegmentsResult(segments=cleaned, raw_text=raw_text)
        except Exception:
            # Fall back to deterministic segmenting to guarantee an API response.
            return GeminiSegmentsResult(
                segments=fallback_segment_words(words),
                raw_text=raw_text,
            )


