from __future__ import annotations

import subprocess
import tempfile
from pathlib import Path
from typing import BinaryIO

VIDEO_EXTENSIONS = {".mp4", ".mkv", ".avi", ".mov", ".webm", ".flv", ".wmv", ".m4v", ".mpeg", ".mpg"}
AUDIO_EXTENSIONS = {".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac", ".wma"}


class AudioExtractionError(RuntimeError):
    pass


def is_video_file(filename: str) -> bool:
    return Path(filename).suffix.lower() in VIDEO_EXTENSIONS


def is_audio_file(filename: str) -> bool:
    return Path(filename).suffix.lower() in AUDIO_EXTENSIONS


def _try_stream_copy(input_path: Path, output_path: Path) -> bool:
    """
    Try to extract audio by stream copy (no re-encoding).
    This is nearly instant for videos with compatible audio codecs (AAC, MP3).
    Returns True on success, False if copy failed.
    """
    result = subprocess.run(
        [
            "ffmpeg",
            "-i", str(input_path),
            "-vn",              # No video
            "-c:a", "copy",     # Copy audio stream directly (no re-encode)
            "-y",
            str(output_path),
        ],
        capture_output=True,
        timeout=60,
    )
    return result.returncode == 0 and output_path.exists() and output_path.stat().st_size > 0


def _reencode_audio(input_path: Path, output_path: Path) -> subprocess.CompletedProcess:
    """
    Re-encode audio as a fallback. Uses fast settings optimized for speech:
    - Mono (speech doesn't need stereo)
    - 16kHz sample rate (sufficient for speech recognition)
    - Low bitrate (64k is plenty for speech)
    """
    return subprocess.run(
        [
            "ffmpeg",
            "-i", str(input_path),
            "-vn",
            "-c:a", "aac",
            "-b:a", "64k",      # Low bitrate is fine for speech
            "-ar", "16000",     # 16kHz is standard for speech recognition
            "-ac", "1",         # Mono
            "-y",
            str(output_path),
        ],
        capture_output=True,
        timeout=300,
    )


def extract_audio(file_obj: BinaryIO, original_filename: str) -> tuple[BinaryIO, Path]:
    """
    Extract audio from a video file using FFmpeg.
    Tries stream copy first (instant), falls back to re-encoding if needed.
    Returns (file_object, temp_path) - caller must close and delete.
    """
    suffix = Path(original_filename).suffix.lower()

    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as input_tmp:
        input_tmp.write(file_obj.read())
        input_path = Path(input_tmp.name)

    output_path = input_path.with_suffix(".m4a")

    try:
        # Try stream copy first (nearly instant for MP4/MOV with AAC audio)
        if _try_stream_copy(input_path, output_path):
            return open(output_path, "rb"), output_path

        # Stream copy failed, fall back to re-encoding
        output_path.unlink(missing_ok=True)
        result = _reencode_audio(input_path, output_path)

        if result.returncode != 0:
            stderr = result.stderr.decode(errors="replace")
            raise AudioExtractionError(f"FFmpeg failed: {stderr[:500]}")

        if not output_path.exists() or output_path.stat().st_size == 0:
            raise AudioExtractionError("FFmpeg produced no output")

        return open(output_path, "rb"), output_path

    finally:
        input_path.unlink(missing_ok=True)
