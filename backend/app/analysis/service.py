"""
Analysis service - public interface for the video analysis pipeline.

Runs video summarization (Gemini) and transcription (AssemblyAI) in parallel,
then describes each clip segment.

Usage:
    from app.analysis.service import analyze
    result = await analyze(file, filename, assemblyai_key, gemini_key)
"""
from __future__ import annotations

import asyncio
import shutil
import tempfile
from pathlib import Path
from typing import BinaryIO

from fastapi.concurrency import run_in_threadpool

from app.transcription.service import transcribe, TranscriptionError
from app.transcription.models import TranscriptionResult, SubtitleSegment
from .clips import ClipInterval, compute_clip_intervals, describe_clip, extract_all_clips, get_video_duration_ms
from .gemini import summarize_video
from .models import AnalysisResult, ClipDescription

# Minimum confidence threshold for transcription words
MIN_WORD_CONFIDENCE = 0.7

__all__ = ["analyze", "AnalysisError", "AnalysisResult"]


class AnalysisError(RuntimeError):
    """Raised when video analysis fails."""
    pass


async def analyze(
    file_obj: BinaryIO,
    filename: str,
    *,
    assemblyai_api_key: str,
    gemini_api_key: str,
) -> AnalysisResult:
    """
    Full video analysis pipeline:
    1. Parallel: video summarization + transcription
    2. Extract clips based on transcript segments (+ gaps > 1s)
    3. Parallel: describe each clip with Gemini

    Args:
        file_obj: File-like object containing video
        filename: Original filename
        assemblyai_api_key: AssemblyAI API key
        gemini_api_key: Google Gemini API key

    Returns:
        AnalysisResult with summary, transcription, and clip descriptions

    Raises:
        AnalysisError: If any step fails
    """
    suffix = Path(filename).suffix.lower()
    file_obj.seek(0)
    content = file_obj.read()

    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(content)
        tmp_path = Path(tmp.name)

    # Create temp directory for clips
    clips_dir = Path(tempfile.mkdtemp(prefix="clips_"))

    try:
        # Phase 1: Run summarization and transcription in parallel
        summary_task = _run_summarization(tmp_path, filename, gemini_api_key)
        transcription_task = _run_transcription(tmp_path, filename, assemblyai_api_key, gemini_api_key)

        summary, transcription = await asyncio.gather(
            summary_task,
            transcription_task,
            return_exceptions=True,
        )

        if isinstance(summary, Exception):
            raise AnalysisError(f"Summarization failed: {summary}")
        
        # Handle transcription failure gracefully - continue with empty transcription
        if isinstance(transcription, Exception):
            transcription = TranscriptionResult(
                transcript_id="",
                language_code=None,
                text="",
                segments=[],
                words=[],
            )

        # Filter low-confidence words and rebuild segments
        transcription = _filter_low_confidence(transcription)

        # Phase 2: Compute clip intervals and extract clips
        segments = [{"start": s.start, "end": s.end, "text": s.text} for s in transcription.segments]
        intervals = compute_clip_intervals(segments, min_gap_ms=1000)

        # Fallback: if no intervals, create single clip covering full video
        if not intervals:
            duration_ms = await run_in_threadpool(get_video_duration_ms, tmp_path)
            if duration_ms and duration_ms > 0:
                intervals = [ClipInterval(
                    start_ms=0,
                    end_ms=duration_ms,
                    is_gap=True,  # Mark as gap since there's no transcript
                    transcript=None,
                )]

        # Extract clips (stream copy, fast)
        extracted_clips = await run_in_threadpool(
            extract_all_clips, tmp_path, intervals, clips_dir
        )

        # Phase 3: Describe all clips in parallel
        clip_descriptions = await _describe_all_clips(
            extracted_clips, summary, gemini_api_key
        )

        # Strip confidence scores from words before returning
        transcription = _strip_confidence_scores(transcription)

        return AnalysisResult(
            summary=summary,
            transcription=transcription,
            clips=clip_descriptions,
        )

    finally:
        tmp_path.unlink(missing_ok=True)
        shutil.rmtree(clips_dir, ignore_errors=True)


def _filter_low_confidence(transcription: TranscriptionResult) -> TranscriptionResult:
    """
    Filter out words below MIN_WORD_CONFIDENCE and rebuild segments.
    If all words in a segment are filtered, the segment is removed.
    """
    if not transcription.words:
        return transcription

    # Filter words by confidence
    filtered_words = [
        w for w in transcription.words
        if w.get("confidence", 0) >= MIN_WORD_CONFIDENCE
    ]

    # If no words pass the filter, return empty transcription
    if not filtered_words:
        return TranscriptionResult(
            transcript_id=transcription.transcript_id,
            language_code=transcription.language_code,
            text="",
            segments=[],
            words=[],
        )

    # Rebuild segments from filtered words
    # Group consecutive words into segments (split on gaps > 700ms)
    segments: list[SubtitleSegment] = []
    current_words: list[dict] = []
    
    for word in filtered_words:
        if current_words:
            prev_end = current_words[-1].get("end", 0)
            curr_start = word.get("start", 0)
            # Split on gap > 700ms
            if curr_start - prev_end > 700:
                # Flush current segment
                text = " ".join(w.get("text", "") for w in current_words)
                segments.append(SubtitleSegment(
                    text=text,
                    start=current_words[0].get("start", 0),
                    end=current_words[-1].get("end", 0),
                ))
                current_words = []
        
        current_words.append(word)
    
    # Flush remaining words
    if current_words:
        text = " ".join(w.get("text", "") for w in current_words)
        segments.append(SubtitleSegment(
            text=text,
            start=current_words[0].get("start", 0),
            end=current_words[-1].get("end", 0),
        ))

    # Rebuild full text
    full_text = " ".join(s.text for s in segments)

    return TranscriptionResult(
        transcript_id=transcription.transcript_id,
        language_code=transcription.language_code,
        text=full_text,
        segments=segments,
        words=filtered_words,
    )


def _strip_confidence_scores(transcription: TranscriptionResult) -> TranscriptionResult:
    """Remove confidence scores from words before returning to client."""
    stripped_words = [
        {k: v for k, v in word.items() if k != "confidence"}
        for word in transcription.words
    ]
    return TranscriptionResult(
        transcript_id=transcription.transcript_id,
        language_code=transcription.language_code,
        text=transcription.text,
        segments=transcription.segments,
        words=stripped_words,
    )


async def _run_summarization(
    file_path: Path,
    filename: str,
    gemini_api_key: str,
) -> str:
    """Run video summarization in a thread pool."""
    def _summarize():
        with open(file_path, "rb") as f:
            return summarize_video(gemini_api_key, f, filename)

    return await run_in_threadpool(_summarize)


async def _run_transcription(
    file_path: Path,
    filename: str,
    assemblyai_api_key: str,
    gemini_api_key: str,
) -> TranscriptionResult:
    """Run transcription pipeline."""
    with open(file_path, "rb") as f:
        return await transcribe(
            f,
            filename,
            assemblyai_api_key=assemblyai_api_key,
            gemini_api_key=gemini_api_key,
        )


async def _describe_all_clips(
    clips: list[tuple[ClipInterval, Path]],
    video_summary: str,
    gemini_api_key: str,
) -> list[ClipDescription]:
    """Describe all clips in parallel using Gemini."""
    if not clips:
        return []

    async def describe_one(interval: ClipInterval, clip_path: Path) -> ClipDescription:
        description = await run_in_threadpool(
            describe_clip, gemini_api_key, clip_path, video_summary
        )
        return ClipDescription(
            start_ms=interval.start_ms,
            end_ms=interval.end_ms,
            is_gap=interval.is_gap,
            transcript=interval.transcript,
            description=description,
        )

    tasks = [describe_one(interval, path) for interval, path in clips]
    results = await asyncio.gather(*tasks, return_exceptions=True)

    # Filter out failures, keep successful descriptions
    descriptions = []
    for r in results:
        if isinstance(r, ClipDescription):
            descriptions.append(r)

    # Sort by start time
    descriptions.sort(key=lambda c: c.start_ms)
    return descriptions
