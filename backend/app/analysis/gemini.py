"""
Gemini video summarization module.
Uses the Google Gen AI SDK to analyze video content.
"""
from __future__ import annotations

from pathlib import Path
from typing import BinaryIO

from google import genai


class GeminiSummarizationError(RuntimeError):
    """Raised when video summarization fails."""
    pass


def summarize_video(
    api_key: str,
    file_obj: BinaryIO,
    filename: str,
    *,
    model: str = "gemini-3-flash-preview",
) -> str:
    """
    Upload a video to Gemini and generate a summary.

    Args:
        api_key: Google Gemini API key
        file_obj: File-like object containing the video
        filename: Original filename (used for MIME type detection)
        model: Gemini model to use

    Returns:
        Summary text from the model

    Raises:
        GeminiSummarizationError: If summarization fails
    """
    client = genai.Client(api_key=api_key)

    # Determine MIME type from extension
    suffix = Path(filename).suffix.lower()
    mime_types = {
        ".mp4": "video/mp4",
        ".mkv": "video/x-matroska",
        ".avi": "video/x-msvideo",
        ".mov": "video/quicktime",
        ".webm": "video/webm",
        ".flv": "video/x-flv",
        ".wmv": "video/x-ms-wmv",
        ".m4v": "video/x-m4v",
        ".mpeg": "video/mpeg",
        ".mpg": "video/mpeg",
    }
    mime_type = mime_types.get(suffix, "video/mp4")

    try:
        file_obj.seek(0)
        video_bytes = file_obj.read()

        response = client.models.generate_content(
            model=model,
            contents=[
                genai.types.Part.from_bytes(data=video_bytes, mime_type=mime_type),
                "Summarize this video (speech, progression, premise, etc.) in a brief paragraph.",
            ],
        )

        summary = getattr(response, "text", None) or ""
        if not summary.strip():
            raise GeminiSummarizationError("Empty response from Gemini")

        return summary.strip()

    except GeminiSummarizationError:
        raise
    except Exception as e:
        raise GeminiSummarizationError(f"Summarization failed: {e}")
