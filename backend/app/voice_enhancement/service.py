"""
Voice enhancement service - public interface for Adobe voice enhancement.

Usage:
    from app.voice_enhancement.service import enhance_voice
    result = await enhance_voice(file, filename, adobe_bearer_token)
"""

from __future__ import annotations

import logging
from typing import BinaryIO

from fastapi.concurrency import run_in_threadpool

from .adobe_client import AdobeVoiceEnhancementClient, AdobeVoiceEnhancementError
from .models import VoiceEnhancementResult

__all__ = ["enhance_voice", "VoiceEnhancementError", "VoiceEnhancementResult"]

logger = logging.getLogger(__name__)


class VoiceEnhancementError(RuntimeError):
    """Raised when voice enhancement fails."""
    pass


async def enhance_voice(
    file_obj: BinaryIO,
    filename: str,
    *,
    adobe_bearer_token: str,
    model_version: str = "v2",
) -> VoiceEnhancementResult:
    """
    Enhance voice audio using Adobe's API.

    Args:
        file_obj: Audio file to enhance
        filename: Original filename
        adobe_bearer_token: Adobe API bearer token
        model_version: Model version to use (default "v2")

    Returns:
        VoiceEnhancementResult with job details and enhanced audio URL

    Raises:
        VoiceEnhancementError: If enhancement fails
    """
    logger.info(f"🎙️  Starting voice enhancement for: {filename}")
    client = AdobeVoiceEnhancementClient(adobe_bearer_token)

    try:
        file_obj.seek(0)

        logger.info("📤 Uploading to Adobe and processing...")

        # Run the blocking enhancement flow in a thread pool
        job = await run_in_threadpool(
            client.enhance_blocking,
            file_obj=file_obj,
            filename=filename,
            model_version=model_version,
        )

        if not job.enhance_speech_audio_url:
            logger.error("❌ Enhancement completed but no audio URL returned")
            raise VoiceEnhancementError("Enhancement completed but no audio URL returned")

        logger.info(f"✅ Enhancement successful - Job ID: {job.job_id}")
        logger.info(f"   Duration: {job.duration}s, Model: {job.model_version}")

        return VoiceEnhancementResult(
            job_id=job.job_id,
            track_name=job.track_name,
            duration=job.duration,
            enhanced_audio_url=job.enhance_speech_audio_url,
            model_version=job.model_version,
        )

    except AdobeVoiceEnhancementError as e:
        logger.error(f"❌ Voice enhancement failed: {e}")
        raise VoiceEnhancementError(f"Voice enhancement failed: {e}")
