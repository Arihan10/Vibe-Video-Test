"""
Gemini video analysis client for generating video summaries.
"""
from __future__ import annotations

import json
import tempfile
from pathlib import Path
from typing import BinaryIO

from google import genai
from google.genai import types

from .models import VideoSummary


class GeminiVisionError(RuntimeError):
    """Raised when Gemini video analysis fails."""
    pass


def _extract_json_object(text: str) -> str:
    """Extract JSON object from text response."""
    if not text:
        raise GeminiVisionError("Empty response from Gemini")
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise GeminiVisionError(f"No JSON object found in response: {text[:500]}")
    return text[start : end + 1]


def analyze_video(
    api_key: str,
    file_obj: BinaryIO,
    filename: str,
    *,
    model: str = "gemini-3-flash-preview",
) -> VideoSummary:
    """
    Analyze a video using Gemini's vision capabilities.
    
    Args:
        api_key: Google Gemini API key
        file_obj: File-like object containing video data
        filename: Original filename (for extension detection)
        model: Gemini model to use
    
    Returns:
        VideoSummary with analysis results
    
    Raises:
        GeminiVisionError: If analysis fails
    """
    client = genai.Client(api_key=api_key)
    
    # Write video to temp file for upload
    suffix = Path(filename).suffix.lower()
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        file_obj.seek(0)
        tmp.write(file_obj.read())
        tmp_path = Path(tmp.name)
    
    uploaded_file = None
    try:
        # Upload video to Gemini File API
        uploaded_file = client.files.upload(file=str(tmp_path))
        
        prompt = """Analyze this video and provide a structured JSON response with the following format:
{
    "summary": "A concise 2-3 sentence summary of the video content",
    "key_points": ["Key point 1", "Key point 2", "Key point 3"],
    "visual_description": "Description of the visual elements, scenes, and actions in the video"
}

Focus on:
- What is happening in the video
- Who or what is visible
- The setting and context
- Any important actions or events

Return ONLY valid JSON, no other text."""

        response = client.models.generate_content(
            model=model,
            contents=[uploaded_file, prompt],
        )
        
        raw_text = getattr(response, "text", None) or ""
        
        try:
            obj = json.loads(_extract_json_object(raw_text))
            return VideoSummary(
                summary=str(obj.get("summary", "")),
                key_points=obj.get("key_points", []),
                visual_description=str(obj.get("visual_description", "")),
            )
        except (json.JSONDecodeError, KeyError) as e:
            raise GeminiVisionError(f"Failed to parse Gemini response: {e}")
    
    except Exception as e:
        if isinstance(e, GeminiVisionError):
            raise
        raise GeminiVisionError(f"Video analysis failed: {e}")
    
    finally:
        # Cleanup: delete temp file and uploaded file
        tmp_path.unlink(missing_ok=True)
        if uploaded_file:
            try:
                client.files.delete(name=uploaded_file.name)
            except Exception:
                pass  # Best effort cleanup
