"""
Gemini video summarization module.
Uses the Google Gen AI SDK to analyze video content.
"""
from __future__ import annotations

import subprocess
import tempfile
from pathlib import Path
from typing import BinaryIO

from google import genai


class GeminiSummarizationError(RuntimeError):
    """Raised when video summarization fails."""
    pass


def _strip_video_metadata(input_path: Path, output_path: Path) -> bool:
    """
    Strip metadata and extra streams from video using ffmpeg stream copy.
    This removes Cinematic Mode depth maps, spatial audio tracks, and other
    metadata that cause token bloat in Gemini - without re-encoding (fast).

    Returns True on success, False on failure.
    """
    result = subprocess.run(
        [
            "ffmpeg",
            "-i", str(input_path),
            "-map", "0:v:0",        # Only first video stream
            "-map", "0:a:0?",       # Only first audio stream (optional)
            "-c", "copy",           # Stream copy, no re-encoding
            "-map_metadata", "-1",  # Strip all metadata
            "-y",
            str(output_path),
        ],
        capture_output=True,
        timeout=30,
    )
    return result.returncode == 0 and output_path.exists() and output_path.stat().st_size > 0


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
    suffix = Path(filename).suffix.lower()

    # Save input to temp file for preprocessing
    file_obj.seek(0)
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp_in:
        tmp_in.write(file_obj.read())
        input_path = Path(tmp_in.name)

    # Output as mp4 (widely compatible)
    output_path = input_path.with_suffix(".clean.mp4")

    try:
        # Strip metadata/extra streams to reduce token count
        if _strip_video_metadata(input_path, output_path):
            video_bytes = output_path.read_bytes()
            mime_type = "video/mp4"
        else:
            # Fallback to original if stripping fails
            video_bytes = input_path.read_bytes()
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
    finally:
        input_path.unlink(missing_ok=True)
        output_path.unlink(missing_ok=True)
