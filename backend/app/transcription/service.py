"""
Transcription service - public interface for the transcription pipeline.

Usage:
    from app.transcription.service import transcribe
    result = await transcribe(file, filename, assemblyai_key, gemini_key)
"""
from __future__ import annotations

from pathlib import Path
from typing import BinaryIO

from fastapi.concurrency import run_in_threadpool

from .assemblyai import AssemblyAIClient, AssemblyAIError
from .audio import AudioExtractionError, extract_audio, is_video_file
from .models import SubtitleSegment, TranscriptionResult
from .segmenter import segment_words_with_gemini

# Re-export errors for callers
__all__ = ["transcribe", "TranscriptionError", "TranscriptionResult"]


class TranscriptionError(RuntimeError):
    """Raised when transcription fails."""
    pass


async def transcribe(
    file_obj: BinaryIO,
    filename: str,
    *,
    assemblyai_api_key: str,
    gemini_api_key: str,
) -> TranscriptionResult:
    """
    Full transcription pipeline: audio extraction → transcription → segmentation.

    Args:
        file_obj: File-like object containing video or audio
        filename: Original filename (used to detect video vs audio)
        assemblyai_api_key: AssemblyAI API key
        gemini_api_key: Google Gemini API key

    Returns:
        TranscriptionResult with transcript text, segments, and word-level data

    Raises:
        TranscriptionError: If any step fails
    """
    aai_config = {
        "speaker_labels": True,
        "format_text": True,
        "punctuate": True,
        "language_detection": True,
    }

    aai = AssemblyAIClient(assemblyai_api_key)
    audio_file: BinaryIO | None = None
    audio_temp_path: Path | None = None

    try:
        file_obj.seek(0)

        # Extract audio if this is a video file
        if is_video_file(filename):
            try:
                audio_file, audio_temp_path = await run_in_threadpool(extract_audio, file_obj, filename)
            except AudioExtractionError as e:
                raise TranscriptionError(f"Audio extraction failed: {e}")
            file_to_transcribe = audio_file
        else:
            file_to_transcribe = file_obj

        # Transcribe with AssemblyAI
        try:
            transcript = await run_in_threadpool(
                aai.transcribe_blocking,
                file_obj=file_to_transcribe,
                config=aai_config,
            )
        except AssemblyAIError as e:
            raise TranscriptionError(f"Transcription failed: {e}")

    finally:
        if audio_file:
            audio_file.close()
        if audio_temp_path:
            audio_temp_path.unlink(missing_ok=True)

    # Segment words into subtitle phrases
    segments = await run_in_threadpool(
        segment_words_with_gemini,
        gemini_api_key,
        transcript.transcript_id,
        transcript.words,
    )

    return TranscriptionResult(
        transcript_id=transcript.transcript_id,
        language_code=transcript.language_code,
        text=transcript.text,
        segments=[SubtitleSegment(**s) for s in segments],
        words=transcript.words,
    )
