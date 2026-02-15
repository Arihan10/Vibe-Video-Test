"""
Analysis service - public interface for the video analysis pipeline.

Runs video summarization (Gemini) and transcription (AssemblyAI) in parallel.

Usage:
    from app.analysis.service import analyze
    result = await analyze(file, filename, assemblyai_key, gemini_key)
"""
from __future__ import annotations

import asyncio
import tempfile
from pathlib import Path
from typing import BinaryIO

from fastapi.concurrency import run_in_threadpool

from app.transcription.service import TranscriptionError, transcribe
from app.transcription.models import TranscriptionResult
from .gemini import GeminiSummarizationError, summarize_video
from .models import AnalysisResult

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
    Full video analysis pipeline: parallel summarization + transcription.

    Args:
        file_obj: File-like object containing video
        filename: Original filename
        assemblyai_api_key: AssemblyAI API key
        gemini_api_key: Google Gemini API key

    Returns:
        AnalysisResult with summary and transcription

    Raises:
        AnalysisError: If any step fails
    """
    # Save to temp file so both tasks can read independently
    suffix = Path(filename).suffix.lower()
    file_obj.seek(0)
    content = file_obj.read()

    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(content)
        tmp_path = Path(tmp.name)

    try:
        # Run summarization and transcription in parallel
        summary_task = _run_summarization(tmp_path, filename, gemini_api_key)
        transcription_task = _run_transcription(tmp_path, filename, assemblyai_api_key, gemini_api_key)

        summary, transcription = await asyncio.gather(
            summary_task,
            transcription_task,
            return_exceptions=True,
        )

        # Handle exceptions
        if isinstance(summary, Exception):
            raise AnalysisError(f"Summarization failed: {summary}")
        if isinstance(transcription, Exception):
            raise AnalysisError(f"Transcription failed: {transcription}")

        return AnalysisResult(summary=summary, transcription=transcription)

    finally:
        tmp_path.unlink(missing_ok=True)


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
