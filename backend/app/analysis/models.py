from __future__ import annotations

from pydantic import BaseModel

from app.transcription.models import TranscriptionResult


class VideoSummary(BaseModel):
    """Summary analysis from Gemini video understanding."""
    summary: str
    key_points: list[str]
    visual_description: str


class AnalysisResult(BaseModel):
    """Combined result from parallel video analysis and transcription."""
    summary: VideoSummary
    transcription: TranscriptionResult
