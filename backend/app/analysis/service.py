"""
Analysis service - combines video summary analysis with transcription in parallel.

Usage:
    from app.analysis.service import analyze
    result = await analyze(file, filename, assemblyai_key, gemini_key)
"""
from __future__ import annotations

import asyncio
import io
from typing import BinaryIO

from fastapi.concurrency import run_in_threadpool

from app.transcription.service import TranscriptionError, transcribe
from app.transcription.models import TranscriptionResult

from .gemini_vision import GeminiVisionError, analyze_video
from .models import AnalysisResult, VideoSummary


__all__ = ["analyze", "AnalysisError", "AnalysisResult"]


class AnalysisError(RuntimeError):
    """Raised when analysis fails."""
    pass


async def analyze(
    file_obj: BinaryIO,
    filename: str,
    *,
    assemblyai_api_key: str,
    gemini_api_key: str,
) -> AnalysisResult:
    """
    Analyze a video clip by running transcription and video summary in parallel.
    
    Args:
        file_obj: File-like object containing video
        filename: Original filename
        assemblyai_api_key: AssemblyAI API key for transcription
        gemini_api_key: Google Gemini API key for both transcription segmentation and video analysis
    
    Returns:
        AnalysisResult with both video summary and transcription
    
    Raises:
        AnalysisError: If any step fails
    """
    # Read file contents once and create separate streams for parallel processing
    file_obj.seek(0)
    file_bytes = file_obj.read()
    
    # Create separate file-like objects for each parallel task
    transcription_stream = io.BytesIO(file_bytes)
    vision_stream = io.BytesIO(file_bytes)
    
    async def run_transcription() -> TranscriptionResult:
        try:
            return await transcribe(
                transcription_stream,
                filename,
                assemblyai_api_key=assemblyai_api_key,
                gemini_api_key=gemini_api_key,
            )
        except TranscriptionError as e:
            raise AnalysisError(f"Transcription failed: {e}")
    
    async def run_vision_analysis() -> VideoSummary:
        try:
            return await run_in_threadpool(
                analyze_video,
                gemini_api_key,
                vision_stream,
                filename,
            )
        except GeminiVisionError as e:
            raise AnalysisError(f"Video analysis failed: {e}")
    
    # Run both tasks in parallel
    try:
        transcription_result, summary_result = await asyncio.gather(
            run_transcription(),
            run_vision_analysis(),
        )
    except AnalysisError:
        raise
    except Exception as e:
        raise AnalysisError(f"Analysis failed: {e}")
    
    return AnalysisResult(
        summary=summary_result,
        transcription=transcription_result,
    )
