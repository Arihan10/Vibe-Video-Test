"""
Converter module - transforms SequenceResult into EditorInput format.
"""
from __future__ import annotations

from app.sequencing.models import SequenceResult, ClipAnalysisResult
from app.analysis.models import AnalysisResult, ClipDescription
from .models import EditorInput, EditorClip, EditorSegment, EditorWord


def _get_words_in_range(
    words: list[dict],
    start_ms: int,
    end_ms: int,
) -> list[EditorWord]:
    """Extract words that fall within a time range."""
    result = []
    for w in words:
        w_start = w.get("start", 0)
        w_end = w.get("end", 0)
        # Word overlaps with range
        if w_start < end_ms and w_end > start_ms:
            result.append(EditorWord(
                w=w.get("text", ""),
                s=w_start,
                e=w_end,
            ))
    return result


def _merge_consecutive_clips(
    clips: list[ClipDescription],
    words: list[dict],
) -> list[EditorSegment]:
    """
    Merge consecutive clips with similar characteristics into segments.
    A-ROLL = has transcript, B-ROLL = gap/no transcript.
    """
    if not clips:
        return []

    segments: list[EditorSegment] = []
    
    # Sort clips by start time
    sorted_clips = sorted(clips, key=lambda c: c.start_ms)
    
    current_type: str | None = None
    current_start: int = 0
    current_end: int = 0
    current_visuals: list[str] = []
    current_transcripts: list[str] = []
    
    def flush_segment():
        nonlocal current_type, current_start, current_end, current_visuals, current_transcripts
        if current_type is None:
            return
        
        # Build segment
        visual = " ".join(current_visuals) if current_visuals else ""
        transcript = " ".join(current_transcripts) if current_transcripts else None
        segment_words = _get_words_in_range(words, current_start, current_end) if transcript else []
        
        segments.append(EditorSegment(
            type=current_type,
            start=current_start,
            end=current_end,
            visual=visual,
            transcript=transcript,
            words=segment_words,
        ))
        
        current_type = None
        current_visuals = []
        current_transcripts = []
    
    for clip in sorted_clips:
        clip_type = "B-ROLL" if clip.is_gap or not clip.transcript else "A-ROLL"
        
        # Check if we should merge with current segment
        # Merge if same type and gap is small (< 500ms)
        should_merge = (
            current_type == clip_type and
            current_end is not None and
            clip.start_ms - current_end < 500
        )
        
        if should_merge:
            # Extend current segment
            current_end = clip.end_ms
            if clip.description:
                current_visuals.append(clip.description)
            if clip.transcript:
                current_transcripts.append(clip.transcript)
        else:
            # Flush current and start new
            flush_segment()
            current_type = clip_type
            current_start = clip.start_ms
            current_end = clip.end_ms
            current_visuals = [clip.description] if clip.description else []
            current_transcripts = [clip.transcript] if clip.transcript else []
    
    # Flush final segment
    flush_segment()
    
    return segments


def convert_analysis_to_editor_clip(
    clip_id: str,
    analysis: AnalysisResult,
) -> EditorClip:
    """Convert a single AnalysisResult into an EditorClip."""
    # Get all words from transcription
    words = analysis.transcription.words if analysis.transcription else []
    
    # Merge clips into segments
    segments = _merge_consecutive_clips(analysis.clips, words)
    
    return EditorClip(
        id=clip_id,
        file=clip_id,
        summary=analysis.summary,
        segments=segments,
    )


def convert_sequence_to_editor_input(sequence_result: SequenceResult) -> EditorInput:
    """
    Convert a SequenceResult into the EditorInput format expected by the LLM.
    Only includes successfully analyzed clips.
    """
    editor_clips: list[EditorClip] = []
    
    for clip_result in sequence_result.results:
        if not clip_result.success or not clip_result.result:
            continue
        
        editor_clip = convert_analysis_to_editor_clip(
            clip_result.clip_id,
            clip_result.result,
        )
        editor_clips.append(editor_clip)
    
    return EditorInput(clips=editor_clips)
