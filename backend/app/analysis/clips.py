"""
Clip extraction and description module.
Extracts video clips based on transcript segments and describes them with Gemini.
"""
from __future__ import annotations

import json
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

from google import genai


@dataclass
class ClipInterval:
    """A time interval for a video clip."""
    start_ms: int
    end_ms: int
    is_gap: bool  # True if this is a gap between segments
    transcript: str | None = None  # Transcript text for this segment (None for gaps)


def get_video_duration_ms(video_path: Path) -> int | None:
    """
    Get video duration in milliseconds using ffprobe.
    Returns None if duration cannot be determined.
    """
    try:
        result = subprocess.run(
            [
                "ffprobe",
                "-v", "quiet",
                "-print_format", "json",
                "-show_format",
                str(video_path),
            ],
            capture_output=True,
            timeout=10,
        )
        if result.returncode != 0:
            return None
        
        data = json.loads(result.stdout)
        duration_s = float(data.get("format", {}).get("duration", 0))
        return int(duration_s * 1000) if duration_s > 0 else None
    except Exception:
        return None


class ClipExtractionError(RuntimeError):
    """Raised when clip extraction fails."""
    pass


def compute_clip_intervals(
    segments: list[dict],
    *,
    min_gap_ms: int = 1000,
) -> list[ClipInterval]:
    """
    Compute clip intervals from transcript segments.
    Includes gaps > min_gap_ms as separate clips.

    Args:
        segments: List of segments with 'start', 'end', and 'text' keys (times in ms)
        min_gap_ms: Minimum gap duration to create a separate clip

    Returns:
        List of ClipInterval objects
    """
    if not segments:
        return []

    # Sort segments by start time
    sorted_segs = sorted(segments, key=lambda s: s["start"])
    intervals: list[ClipInterval] = []

    for i, seg in enumerate(sorted_segs):
        # Check for gap before this segment
        if i == 0:
            prev_end = 0
        else:
            prev_end = sorted_segs[i - 1]["end"]

        gap = seg["start"] - prev_end
        if gap >= min_gap_ms:
            intervals.append(ClipInterval(
                start_ms=prev_end,
                end_ms=seg["start"],
                is_gap=True,
                transcript=None,
            ))

        # Add the segment itself
        intervals.append(ClipInterval(
            start_ms=seg["start"],
            end_ms=seg["end"],
            is_gap=False,
            transcript=seg.get("text"),
        ))

    return intervals


def extract_clip(
    video_path: Path,
    output_path: Path,
    start_ms: int,
    end_ms: int,
) -> bool:
    """
    Extract a clip from video using ffmpeg stream copy (fast, no re-encoding).

    Returns True on success.
    """
    start_s = start_ms / 1000.0
    duration_s = (end_ms - start_ms) / 1000.0

    result = subprocess.run(
        [
            "ffmpeg",
            "-ss", str(start_s),      # Seek to start (input seeking = fast)
            "-i", str(video_path),
            "-t", str(duration_s),    # Duration
            "-map", "0:v:0",          # First video stream only
            "-map", "0:a:0?",         # First audio stream (optional)
            "-c", "copy",             # Stream copy, no re-encoding
            "-avoid_negative_ts", "make_zero",
            "-y",
            str(output_path),
        ],
        capture_output=True,
        timeout=30,
    )
    return result.returncode == 0 and output_path.exists() and output_path.stat().st_size > 0


def extract_all_clips(
    video_path: Path,
    intervals: list[ClipInterval],
    output_dir: Path,
) -> list[tuple[ClipInterval, Path]]:
    """
    Extract all clips from video. Returns list of (interval, clip_path) tuples.
    """
    clips: list[tuple[ClipInterval, Path]] = []

    for i, interval in enumerate(intervals):
        clip_path = output_dir / f"clip_{i:04d}.mp4"
        if extract_clip(video_path, clip_path, interval.start_ms, interval.end_ms):
            clips.append((interval, clip_path))

    return clips


def describe_clip(
    api_key: str,
    clip_path: Path,
    video_summary: str,
    *,
    model: str = "gemini-3-flash-preview",
) -> str:
    """
    Send a clip to Gemini and get a description.

    Args:
        api_key: Gemini API key
        clip_path: Path to the video clip
        video_summary: Summary of the full video for context
        model: Gemini model to use

    Returns:
        Description of what happens in the clip
    """
    client = genai.Client(api_key=api_key)

    video_bytes = clip_path.read_bytes()
    prompt = (
        f"Describe in a brief sentence what happens in the following short video clip. "
        f"For context, the clip is part of a larger video, with the context for the full video being: "
        f"'{video_summary}'"
    )

    response = client.models.generate_content(
        model=model,
        contents=[
            genai.types.Part.from_bytes(data=video_bytes, mime_type="video/mp4"),
            prompt,
        ],
    )

    return (getattr(response, "text", None) or "").strip()
