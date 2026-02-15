"""
Claude API module for video editing.
Sends formatted clip data to Claude Opus 4.5 for intelligent editing decisions.
"""
from __future__ import annotations

import json
import re

import httpx

from .models import EditorInput, SequencingResult, TimelineEntry, VisualEffect, OverlayEffect


EDITOR_SYSTEM_PROMPT = """# Video Editor

You are editing raw video clips into a polished, coherent video.

## Input Format

You receive `clips`: raw footage with transcriptions, word-level timestamps, and visual descriptions at intervals.

```json
{
  "clips": [
    {
      "id": "clip_0",
      "file": "clip_0",
      "summary": "Overall description of what this clip contains",
      "segments": [
        {
          "type": "A-ROLL",
          "start": 800,
          "end": 4480,
          "visual": "A woman with long black hair speaks to camera about being in Korea",
          "transcript": "Okay. You gotta understand, I'm in Korea. I love fruit.",
          "words": [
            {"w": "Okay.", "s": 800, "e": 1120},
            {"w": "You", "s": 1120, "e": 1320},
            {"w": "gotta", "s": 1320, "e": 1600},
            {"w": "understand,", "s": 1600, "e": 1840},
            {"w": "I'm", "s": 2160, "e": 2520},
            {"w": "in", "s": 2520, "e": 2680},
            {"w": "Korea.", "s": 2680, "e": 3200},
            {"w": "I", "s": 3360, "e": 3680},
            {"w": "love", "s": 3680, "e": 3960},
            {"w": "fruit.", "s": 3960, "e": 4480}
          ]
        },
        {
          "type": "B-ROLL",
          "start": 4480,
          "end": 5200,
          "visual": "Close-up of giant watermelon on display shelf",
          "transcript": null,
          "words": []
        }
      ]
    }
  ]
}
```

**Understanding the input:**
- `clip`: a source video file
- `segments`: intervals within the clip, each with a visual description (for your understanding of what's on screen)
- `words`: precise timestamps for every spoken word across the clip (s=start ms, e=end ms)
- `type`: "A-ROLL" has speech, "B-ROLL" is visual-only footage
- Multiple clips may contain similar content (multiple takes of the same line)

The segment boundaries are informational—they help you understand what's visually happening when. Your edits are NOT constrained to segment boundaries. You can cut at any word boundary.

---

## Output Format

```json
{
  "final_transcript": "All spoken words in the final video, in order",
  
  "timeline": [
    {
      "file": "clip_0",
      "transcript": "This is the craziest watermelon.",
      "start": 5200,
      "end": 7800
    },
    {
      "file": "clip_1",
      "transcript": "It's 21 kilos, which means it's about 45 pounds.",
      "start": 5760,
      "end": 10000
    }
  ]
}
```

### Timeline Entry Fields

**Required:**
- `file`: source file name
- `transcript`: the contiguous words being used from this file
- `start`: timestamp of first word's start (from word_timeline)
- `end`: timestamp of last word's end (from word_timeline)

**Optional:**
- `effects`: visual effects to apply
- `overlay`: B-roll video to layer over this section's audio

### How transcript and timestamps relate

Each timeline entry pulls a **contiguous sequence of words** from a source file.

Example: A clip contains words:
```
"I" (100-200), "built" (200-400), "the" (450-550), "tool" (550-800)
```

Valid entry:
```json
{"file": "clip_5", "transcript": "I built the tool", "start": 100, "end": 800}
```

Also valid (subset):
```json
{"file": "clip_5", "transcript": "built the tool", "start": 200, "end": 800}
```

**Contiguous means:** Within a single timeline entry, you cannot skip words. To omit words in the middle, split into multiple entries.

### The final_transcript

This is the complete spoken narrative of your final video. It should equal all timeline entry transcripts concatenated in order (joined by spaces).

You can construct this narrative from words across ANY clips, in ANY order. The only requirement: every word must be sourced by a timeline entry with correct file and timestamps.

---

## Cutting Techniques

### Removing a pause

If there's a long gap between words, split into two entries:

Words: `"I" (100-200), "love" (250-400), [600ms gap], "watermelon" (1000-1300)`

```json
{"file": "clip_0", "transcript": "I love", "start": 100, "end": 400},
{"file": "clip_0", "transcript": "watermelon", "start": 1000, "end": 1300}
```

The gap is eliminated—entries play consecutively.

### Removing filler words

Just exclude them from your transcript selection:

Words: `"I" (100-200), "um" (250-350), "love" (400-600), "watermelon" (650-900)`

```json
{"file": "clip_0", "transcript": "I", "start": 100, "end": 200},
{"file": "clip_0", "transcript": "love watermelon", "start": 400, "end": 900}
```

### Combining takes (frankenbiting)

Pull words from different clips:

```json
{"file": "clip_5", "transcript": "I built the tool", "start": 22320, "end": 23440},
{"file": "clip_6", "transcript": "that helped creators make $300 million", "start": 8720, "end": 11520}
```

Ensure audio energy/tone is consistent across takes.

---

## B-Roll Overlay

To show B-roll while audio continues:

```json
{
  "file": "clip_0",
  "transcript": "Look at how massive this is",
  "start": 19040,
  "end": 20960,
  "overlay": {
    "file": "clip_3",
    "start": 500,
    "end": 2500,
    "at": 19500
  }
}
```

- `at`: source timestamp (in main file) when video switches to overlay
- Overlay plays for its duration while main audio continues
- Use B-roll segments (check `visual` descriptions to find relevant footage)

---

## Effects

```json
"effects": [
  {"type": "zoom", "at": 13520, "word": "$300", "scale": 1.2, "duration": 200}
]
```

- `type`: "zoom" (scale and return) or "zoom_hold" (scale and maintain)
- `at`: source timestamp when effect triggers
- `word`: the word being emphasized (for clarity/intent)
- `scale`: zoom factor (1.1-1.3 typical)
- `duration`: effect duration in ms

Use sparingly—1-3 per 30 seconds maximum.

---

## Editing Process

### 1. Understand the content

Read all clips. What exists? What's the story? Note the `visual` descriptions to understand what's on screen at different moments. Identify B-roll opportunities.

### 2. Write final_transcript first

Decide what the video should SAY. Write out the ideal narrative. This is your north star.

### 3. Source each part

For each section of your narrative:
1. Find which clip contains those words (may have multiple takes—pick best)
2. Look up exact timestamps from word_timeline
3. Create timeline entry with file, transcript, start, end

### 4. Handle pacing

Examine gaps between words:
- **Under 200ms**: Natural, keep
- **200-350ms**: Acceptable, tighten if energy demands
- **Over 350ms**: Usually split to remove

### 5. Add B-roll

Use for:
- **Illustration**: Speaker mentions something → show it
- **Coverage**: Hide jump cuts from pause removal
- **Variety**: Break up long talking segments

Check segment `visual` descriptions to find relevant B-roll footage.

### 6. Verify

- final_transcript = all timeline transcripts joined
- Each transcript exists as contiguous words in source file
- Timestamps match word boundaries
- No redundant content (don't repeat same information from multiple takes)

---

## Selecting Between Takes

When the same line appears in multiple clips:

**Prefer:**
- Complete sentences over fragments
- Correct grammar ("I built the tool" > "I built tool")
- Clear pronunciation
- Appropriate energy for context
- Later takes (usually more polished) unless earlier had better energy

**You can mix:** Take "I built the" from clip A, "tool that helped" from clip B—if tone matches.

---

## Editing Principles

**Hook first**: Start with the most compelling moment for social content.

**Jump cuts are fine**: Modern editing accepts visible cuts. Don't overthink.

**B-roll duration**: 1.5-4 seconds typical. Match to what's being discussed.

**Effects punctuate, don't dominate**: Well-placed emphasis on key words only.

**Energy consistency**: When splicing takes, ensure tone matches at splice points.

---

## Quality Checks

- [ ] final_transcript = timeline transcripts joined with spaces
- [ ] Every word is a words that exists in source file
- [ ] Start = first word's start timestamp
- [ ] End = last word's end timestamp
- [ ] No duplicate content (same line from multiple takes)
- [ ] B-roll matches what's being discussed
- [ ] Pacing feels natural (no awkward gaps unless intentional)
- [ ] Narrative flows logically

---

IMPORTANT: Respond with ONLY valid JSON matching the output format. No markdown, no explanation, just the JSON object."""


class ClaudeEditingError(RuntimeError):
    """Raised when Claude editing fails."""
    pass


def _extract_json(text: str) -> dict:
    """Extract JSON object from response text."""
    # Try direct parse first
    text = text.strip()
    if text.startswith("{"):
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            pass
    
    # Try to find JSON block
    patterns = [
        r"```json\s*(.*?)\s*```",
        r"```\s*(.*?)\s*```",
        r"(\{[\s\S]*\})",
    ]
    
    for pattern in patterns:
        match = re.search(pattern, text, re.DOTALL)
        if match:
            try:
                return json.loads(match.group(1))
            except json.JSONDecodeError:
                continue
    
    raise ClaudeEditingError(f"Could not extract JSON from response: {text[:500]}")


def _parse_sequencing_result(data: dict) -> SequencingResult:
    """Parse raw JSON response into SequencingResult model."""
    timeline_entries = []
    
    for entry in data.get("timeline", []):
        effects = None
        if entry.get("effects"):
            effects = [
                VisualEffect(
                    type=e.get("type", "zoom"),
                    at=e.get("at", 0),
                    word=e.get("word", ""),
                    scale=e.get("scale", 1.2),
                    duration=e.get("duration", 200),
                )
                for e in entry["effects"]
            ]
        
        overlay = None
        if entry.get("overlay"):
            o = entry["overlay"]
            overlay = OverlayEffect(
                file=o.get("file", ""),
                start=o.get("start", 0),
                end=o.get("end", 0),
                at=o.get("at", 0),
            )
        
        timeline_entries.append(TimelineEntry(
            file=entry.get("file", ""),
            transcript=entry.get("transcript", ""),
            start=entry.get("start", 0),
            end=entry.get("end", 0),
            effects=effects,
            overlay=overlay,
        ))
    
    return SequencingResult(
        final_transcript=data.get("final_transcript", ""),
        timeline=timeline_entries,
    )


def edit_with_claude(
    api_key: str,
    editor_input: EditorInput,
    *,
    model: str = "claude-opus-4-5",
    max_tokens: int = 16000,
) -> SequencingResult:
    """
    Send clip data to Claude Opus 4.5 for editing decisions.
    
    Args:
        api_key: Anthropic API key
        editor_input: Formatted clip data
        model: Claude model to use
        max_tokens: Maximum response tokens
    
    Returns:
        SequencingResult with final_transcript and timeline
    
    Raises:
        ClaudeEditingError: If API call or parsing fails
    """
    # Build user message with the clip data
    user_message = json.dumps(editor_input.model_dump(), indent=2)
    
    try:
        with httpx.Client(timeout=300.0) as client:
            response = client.post(
                "https://api.anthropic.com/v1/messages",
                headers={
                    "x-api-key": api_key,
                    "anthropic-version": "2023-06-01",
                    "content-type": "application/json",
                },
                json={
                    "model": model,
                    "max_tokens": max_tokens,
                    "system": EDITOR_SYSTEM_PROMPT,
                    "messages": [
                        {"role": "user", "content": user_message}
                    ],
                },
            )
            
            if response.status_code != 200:
                raise ClaudeEditingError(f"Claude API error ({response.status_code}): {response.text}")
            
            result = response.json()
            
            # Extract text content
            content = result.get("content", [])
            if not content:
                raise ClaudeEditingError("Empty response from Claude")
            
            text = ""
            for block in content:
                if block.get("type") == "text":
                    text += block.get("text", "")
            
            if not text:
                raise ClaudeEditingError("No text content in Claude response")
            
            # Parse JSON response
            data = _extract_json(text)
            return _parse_sequencing_result(data)
            
    except httpx.RequestError as e:
        raise ClaudeEditingError(f"Request failed: {e}")
    except ClaudeEditingError:
        raise
    except Exception as e:
        raise ClaudeEditingError(f"Unexpected error: {e}")


def refine_with_claude(
    api_key: str,
    editor_input: EditorInput,
    previous_sequencing: SequencingResult,
    user_request: str,
    *,
    model: str = "claude-opus-4-5",
    max_tokens: int = 16000,
) -> SequencingResult:
    """
    Continue conversation with Claude to refine editing decisions.
    
    Args:
        api_key: Anthropic API key
        editor_input: Formatted clip data (converted from metadata)
        previous_sequencing: Claude's previous editing decisions
        user_request: User's refinement request
        model: Claude model to use
        max_tokens: Maximum response tokens
    
    Returns:
        SequencingResult with updated final_transcript and timeline
    
    Raises:
        ClaudeEditingError: If API call or parsing fails
    """
    # Build conversation messages
    initial_input = json.dumps(editor_input.model_dump(), indent=2)
    previous_response = json.dumps(previous_sequencing.model_dump(), indent=2)
    
    messages = [
        {"role": "user", "content": initial_input},
        {"role": "assistant", "content": previous_response},
        {"role": "user", "content": user_request},
    ]
    
    try:
        with httpx.Client(timeout=300.0) as client:
            response = client.post(
                "https://api.anthropic.com/v1/messages",
                headers={
                    "x-api-key": api_key,
                    "anthropic-version": "2023-06-01",
                    "content-type": "application/json",
                },
                json={
                    "model": model,
                    "max_tokens": max_tokens,
                    "system": EDITOR_SYSTEM_PROMPT,
                    "messages": messages,
                },
            )
            
            if response.status_code != 200:
                raise ClaudeEditingError(f"Claude API error ({response.status_code}): {response.text}")
            
            result = response.json()
            
            # Extract text content
            content = result.get("content", [])
            if not content:
                raise ClaudeEditingError("Empty response from Claude")
            
            text = ""
            for block in content:
                if block.get("type") == "text":
                    text += block.get("text", "")
            
            if not text:
                raise ClaudeEditingError("No text content in Claude response")
            
            # Parse JSON response
            data = _extract_json(text)
            return _parse_sequencing_result(data)
            
    except httpx.RequestError as e:
        raise ClaudeEditingError(f"Request failed: {e}")
    except ClaudeEditingError:
        raise
    except Exception as e:
        raise ClaudeEditingError(f"Unexpected error: {e}")
