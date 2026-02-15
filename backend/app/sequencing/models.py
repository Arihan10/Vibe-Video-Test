from __future__ import annotations

from pydantic import BaseModel, Field

from app.analysis.models import AnalysisResult


class ClipInput(BaseModel):
    """Input for a single video clip in a sequence."""
    clip_id: str = Field(..., description="Unique identifier for this clip")
    filename: str = Field(..., description="Original filename of the clip")


class ClipAnalysisResult(BaseModel):
    """Result of analyzing a single clip in a sequence."""
    clip_id: str = Field(..., description="Unique identifier for this clip")
    success: bool = Field(..., description="Whether analysis succeeded")
    error: str | None = Field(None, description="Error message if analysis failed")
    result: AnalysisResult | None = Field(None, description="Analysis result if successful")


class SequenceResult(BaseModel):
    """Result of analyzing a sequence of video clips."""
    total_clips: int = Field(..., description="Total number of clips submitted")
    successful: int = Field(..., description="Number of successfully analyzed clips")
    failed: int = Field(..., description="Number of failed analyses")
    results: list[ClipAnalysisResult] = Field(default_factory=list)
