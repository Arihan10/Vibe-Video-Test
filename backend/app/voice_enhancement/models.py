"""Data models for voice enhancement."""

from __future__ import annotations
from pydantic import BaseModel


class VoiceEnhancementResult(BaseModel):
    """Result of voice enhancement operation."""

    job_id: str
    track_name: str
    duration: float | None
    enhanced_audio_url: str
    model_version: str
