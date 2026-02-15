from __future__ import annotations

from pydantic import BaseModel, Field

from app.transcription.models import TranscriptionResult


class ClipDescription(BaseModel):
    """Description of a single video clip."""
    start_ms: int = Field(..., description="Start time in milliseconds")
    end_ms: int = Field(..., description="End time in milliseconds")
    is_gap: bool = Field(..., description="True if this clip is a gap between transcript segments")
    transcript: str | None = Field(None, description="Transcript text for this segment (null for gaps)")
    description: str = Field(..., description="AI-generated description of what happens in the clip")


class AnalysisResult(BaseModel):
    """Combined result of video analysis: AI summary + transcription + clip descriptions."""
    summary: str
    transcription: TranscriptionResult
    clips: list[ClipDescription] = Field(default_factory=list)
