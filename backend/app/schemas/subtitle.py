from __future__ import annotations

from typing import Any, Optional

from pydantic import BaseModel, Field


class SubtitleSegment(BaseModel):
    text: str
    start: int = Field(..., description="Start time in milliseconds")
    end: int = Field(..., description="End time in milliseconds")


class SubtitleResponse(BaseModel):
    transcript_id: str
    language_code: Optional[str] = None
    text: str
    # "phrases" is the user-facing name for subtitle segments.
    phrases: list[SubtitleSegment]
    # Kept for backwards-compatibility with earlier responses.
    segments: list[SubtitleSegment]
    # Always include word-level timestamps.
    words: list[dict[str, Any]]


