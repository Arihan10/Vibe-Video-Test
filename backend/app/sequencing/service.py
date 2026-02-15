"""
Sequencing service - analyzes multiple video clips in parallel.

Takes a set of video clips and runs the analysis pipeline on each one
concurrently, aggregating results.

Usage:
    from app.sequencing.service import analyze_sequence
    result = await analyze_sequence(clips, assemblyai_key, gemini_key)
"""
from __future__ import annotations

import asyncio
from typing import BinaryIO

from app.analysis.service import analyze, AnalysisError
from .models import ClipAnalysisResult, SequenceResult

__all__ = ["analyze_sequence", "SequencingError", "SequenceResult"]


class SequencingError(RuntimeError):
    """Raised when sequence analysis fails entirely."""
    pass


async def _analyze_single_clip(
    clip_id: str,
    file_obj: BinaryIO,
    filename: str,
    assemblyai_api_key: str,
    gemini_api_key: str,
) -> ClipAnalysisResult:
    """
    Analyze a single clip and wrap the result.
    Catches errors so one failing clip doesn't break the batch.
    """
    try:
        result = await analyze(
            file_obj,
            filename,
            assemblyai_api_key=assemblyai_api_key,
            gemini_api_key=gemini_api_key,
        )
        return ClipAnalysisResult(
            clip_id=clip_id,
            success=True,
            error=None,
            result=result,
        )
    except AnalysisError as e:
        return ClipAnalysisResult(
            clip_id=clip_id,
            success=False,
            error=str(e),
            result=None,
        )
    except Exception as e:
        return ClipAnalysisResult(
            clip_id=clip_id,
            success=False,
            error=f"Unexpected error: {e}",
            result=None,
        )


async def analyze_sequence(
    clips: list[tuple[str, BinaryIO, str]],
    *,
    assemblyai_api_key: str,
    gemini_api_key: str,
    max_concurrent: int | None = None,
) -> SequenceResult:
    """
    Analyze multiple video clips in parallel.

    Args:
        clips: List of (clip_id, file_obj, filename) tuples
        assemblyai_api_key: AssemblyAI API key
        gemini_api_key: Google Gemini API key
        max_concurrent: Maximum concurrent analyses (None = unlimited)

    Returns:
        SequenceResult with individual clip results

    Raises:
        SequencingError: If the sequence analysis fails entirely
    """
    if not clips:
        return SequenceResult(
            total_clips=0,
            successful=0,
            failed=0,
            results=[],
        )

    # Create tasks for all clips
    if max_concurrent and max_concurrent > 0:
        # Use semaphore to limit concurrency
        semaphore = asyncio.Semaphore(max_concurrent)

        async def limited_analyze(clip_id: str, file_obj: BinaryIO, filename: str):
            async with semaphore:
                return await _analyze_single_clip(
                    clip_id, file_obj, filename,
                    assemblyai_api_key, gemini_api_key,
                )

        tasks = [
            limited_analyze(clip_id, file_obj, filename)
            for clip_id, file_obj, filename in clips
        ]
    else:
        # Unlimited concurrency
        tasks = [
            _analyze_single_clip(
                clip_id, file_obj, filename,
                assemblyai_api_key, gemini_api_key,
            )
            for clip_id, file_obj, filename in clips
        ]

    results = await asyncio.gather(*tasks, return_exceptions=True)

    # Process results
    clip_results: list[ClipAnalysisResult] = []
    for i, r in enumerate(results):
        if isinstance(r, Exception):
            clip_id = clips[i][0]
            clip_results.append(ClipAnalysisResult(
                clip_id=clip_id,
                success=False,
                error=f"Task failed: {r}",
                result=None,
            ))
        else:
            clip_results.append(r)

    successful = sum(1 for r in clip_results if r.success)
    failed = len(clip_results) - successful

    return SequenceResult(
        total_clips=len(clips),
        successful=successful,
        failed=failed,
        results=clip_results,
    )
