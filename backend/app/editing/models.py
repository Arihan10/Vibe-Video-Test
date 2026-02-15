from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


# --- Editor Input Format ---

class EditorWord(BaseModel):
    """A single word with timestamps."""
    w: str = Field(..., description="The word text")
    s: int = Field(..., description="Start time in milliseconds")
    e: int = Field(..., description="End time in milliseconds")


class EditorSegment(BaseModel):
    """A segment within a clip (A-ROLL or B-ROLL)."""
    type: str = Field(..., description="'A-ROLL' (has speech) or 'B-ROLL' (visual only)")
    start: int = Field(..., description="Start time in milliseconds")
    end: int = Field(..., description="End time in milliseconds")
    visual: str = Field(..., description="Description of what's visually happening")
    transcript: str | None = Field(None, description="Transcript text (null for B-ROLL)")
    words: list[EditorWord] = Field(default_factory=list)


class EditorClip(BaseModel):
    """A single clip ready for the editor."""
    id: str = Field(..., description="Clip identifier")
    file: str = Field(..., description="Source file name")
    summary: str = Field(..., description="Overall description of clip contents")
    segments: list[EditorSegment] = Field(default_factory=list)


class EditorInput(BaseModel):
    """Input format for the video editor LLM."""
    clips: list[EditorClip] = Field(default_factory=list)


# --- Editor Output Format ---

class OverlayEffect(BaseModel):
    """B-roll overlay specification."""
    file: str = Field(..., description="B-roll source file")
    start: int = Field(..., description="Start timestamp in overlay file")
    end: int = Field(..., description="End timestamp in overlay file")
    at: int = Field(..., description="Source timestamp when overlay begins")


class VisualEffect(BaseModel):
    """Visual effect specification."""
    type: str = Field(..., description="'zoom' or 'zoom_hold'")
    at: int = Field(..., description="Source timestamp when effect triggers")
    word: str = Field(..., description="The word being emphasized")
    scale: float = Field(1.2, description="Zoom scale factor")
    duration: int = Field(200, description="Effect duration in ms")


class TimelineEntry(BaseModel):
    """A single entry in the edit timeline."""
    file: str = Field(..., description="Source file name")
    transcript: str = Field(..., description="Contiguous words from this file")
    start: int = Field(..., description="Start timestamp of first word")
    end: int = Field(..., description="End timestamp of last word")
    effects: list[VisualEffect] | None = Field(None, description="Visual effects to apply")
    overlay: OverlayEffect | None = Field(None, description="B-roll overlay")


class SequencingResult(BaseModel):
    """Output from the Claude video editor."""
    final_transcript: str = Field(..., description="Complete spoken narrative of final video")
    timeline: list[TimelineEntry] = Field(default_factory=list)


class EditResult(BaseModel):
    """Final combined output: sequencing decisions + full analysis metadata."""
    sequencing: SequencingResult = Field(..., description="Claude's editing decisions")
    metadata: dict = Field(..., description="Full SequenceResult from analysis pipeline")


class RefineRequest(BaseModel):
    """Request to refine an existing edit with user feedback."""
    sequencing: SequencingResult = Field(..., description="Previous sequencing result")
    metadata: dict = Field(..., description="Full SequenceResult from analysis pipeline")
    user_request: str = Field(..., description="User's refinement request")
