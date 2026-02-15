from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class SubtitleSegment(BaseModel):
    text: str
    start: int = Field(..., description="Start time in milliseconds")
    end: int = Field(..., description="End time in milliseconds")


class TranscriptionResult(BaseModel):
    transcript_id: str
    language_code: str | None = None
    text: str
    segments: list[SubtitleSegment]
    words: list[dict[str, Any]]
