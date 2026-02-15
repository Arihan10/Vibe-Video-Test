from __future__ import annotations

from pydantic import BaseModel

from app.transcription.models import TranscriptionResult


class AnalysisResult(BaseModel):
    """Combined result of video analysis: AI summary + transcription."""
    summary: str
    transcription: TranscriptionResult
