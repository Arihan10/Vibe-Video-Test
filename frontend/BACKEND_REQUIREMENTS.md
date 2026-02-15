# Backend API Requirements

## Overview

The frontend now uses **filename-based mapping** instead of arbitrary clip IDs. Your backend MUST return actual uploaded filenames in its response.

## API Endpoint

```
POST /api/edit
Content-Type: multipart/form-data
```

### Request

Files are uploaded with the `files` field:

```javascript
const formData = new FormData();
formData.append('files', file1); // e.g., video1.mp4
formData.append('files', file2); // e.g., video2.mp4
```

### Response Format

```json
{
  "sequencing": {
    "final_transcript": "Full transcript text here",
    "timeline": [
      {
        "file": "video1.mp4",        // ✅ USE ACTUAL FILENAME
        "transcript": "Hello world",
        "start": 160,                // Milliseconds in source video
        "end": 3520,                 // Milliseconds in source video
        "effects": null,
        "overlay": {                 // Optional B-roll overlay
          "file": "video2.mp4",      // ✅ USE ACTUAL FILENAME
          "start": 0,                // Milliseconds in overlay source
          "end": 1200,               // Milliseconds in overlay source
          "at": 2000                 // When to show overlay (ms in main clip)
        }
      }
    ]
  },
  "metadata": {
    "total_clips": 2,
    "successful": 2,
    "failed": 0,
    "results": [
      {
        "clip_id": "video1.mp4",     // ✅ MUST MATCH timeline[].file
        "success": true,
        "error": null,
        "result": {
          "summary": "Video description",
          "transcription": {
            "transcript_id": "uuid-here",
            "language_code": "en",
            "text": "Full transcript",
            "segments": [
              {
                "text": "Hello world",
                "start": 160,        // Milliseconds
                "end": 3520          // Milliseconds
              }
            ],
            "words": [
              {
                "text": "Hello",
                "start": 160,        // Milliseconds in SOURCE video
                "end": 840,          // Milliseconds in SOURCE video
                "speaker": "A"
              },
              {
                "text": "world",
                "start": 840,
                "end": 1520,
                "speaker": "A"
              }
            ]
          },
          "clips": [...]  // Optional clip metadata
        }
      }
    ]
  }
}
```

## Critical Requirements

### 1. Use Actual Filenames

❌ **DON'T DO THIS:**
```json
{
  "file": "clip_0",           // Wrong! Arbitrary ID
  "clip_id": "clip_0"         // Wrong! Arbitrary ID
}
```

✅ **DO THIS:**
```json
{
  "file": "video1.mp4",       // Correct! Actual filename
  "clip_id": "video1.mp4"     // Correct! Matches filename
}
```

### 2. Match Filenames Exactly

- Filenames are **case-sensitive**
- `"video1.mp4"` ≠ `"Video1.mp4"`
- `"clip.MOV"` ≠ `"clip.mov"`
- Use the EXACT filename from the uploaded file

### 3. Timestamps Must Match Video Content

- `start` and `end` are in **milliseconds**
- They represent **absolute positions** in the source video file
- Example: If "Hello" is spoken from 0.16s to 0.84s in the video:
  - `"start": 160`
  - `"end": 840`

### 4. Word-level Timestamps

- Each word must have accurate start/end times
- Used for:
  - Audio synchronization
  - Caption highlighting
  - Word-level editing

### 5. Timeline Consistency

For each timeline entry:
- `sequencing.timeline[].file` must match a `metadata.results[].clip_id`
- `start` and `end` define the range of words to include
- Only words within `[start, end)` range will be used
- The range must be within the video's duration

## Example Flow

### 1. User Uploads Files

```javascript
// User selects files:
// - vacation.mp4 (30 seconds)
// - party.mov (15 seconds)

// Frontend uploads them
const formData = new FormData();
formData.append('files', vacation_file);  // Original name: "vacation.mp4"
formData.append('files', party_file);     // Original name: "party.mov"
```

### 2. Backend Processes

```python
# Backend receives files
files = request.files.getlist('files')

# For each file:
for file in files:
    filename = file.filename  # e.g., "vacation.mp4"

    # 1. Save/process the file
    # 2. Transcribe it
    # 3. Return response with ACTUAL FILENAME

    results.append({
        "clip_id": filename,  # ✅ Use actual filename
        "result": {
            "transcription": {
                "words": [...]  # With accurate timestamps
            }
        }
    })
```

### 3. Backend Returns Response

```json
{
  "sequencing": {
    "timeline": [
      {
        "file": "vacation.mp4",     // ✅ Actual filename
        "transcript": "We went to the beach",
        "start": 0,
        "end": 5000
      },
      {
        "file": "party.mov",        // ✅ Actual filename
        "transcript": "Happy birthday",
        "start": 0,
        "end": 3000
      }
    ]
  },
  "metadata": {
    "results": [
      {
        "clip_id": "vacation.mp4",  // ✅ Matches timeline
        "result": { "transcription": {...} }
      },
      {
        "clip_id": "party.mov",     // ✅ Matches timeline
        "result": { "transcription": {...} }
      }
    ]
  }
}
```

### 4. Frontend Maps Files

```javascript
// Frontend receives uploaded files
files.forEach(file => {
  const blobUrl = URL.createObjectURL(file);
  setFileUrl(file.name, blobUrl);  // Maps "vacation.mp4" → blob URL
});

// Later, data-loader processes backend response
const videoPath = getFileUrl("vacation.mp4");  // ✅ Found!
```

## Common Mistakes

### Mistake 1: Using Index-based IDs

❌ **Wrong:**
```python
# Backend assigns arbitrary IDs
for i, file in enumerate(files):
    results.append({
        "clip_id": f"clip_{i}",  # Wrong!
        # ...
    })
```

✅ **Correct:**
```python
# Backend uses actual filenames
for file in files:
    results.append({
        "clip_id": file.filename,  # Correct!
        # ...
    })
```

### Mistake 2: Case Mismatch

❌ **Wrong:**
```python
# File uploaded as "Video1.mp4"
# Backend returns "video1.mp4" (lowercase)
# Frontend can't find it!
```

✅ **Correct:**
```python
# Preserve exact filename
filename = file.filename  # Keep original case
```

### Mistake 3: Wrong Timestamps

❌ **Wrong:**
```json
{
  "words": [
    {"text": "Hello", "start": 0, "end": 100}  // Wrong! Not in source video
  ]
}
```

✅ **Correct:**
```json
{
  "words": [
    {"text": "Hello", "start": 160, "end": 840}  // Correct! Actual position
  ]
}
```

## Testing Your Backend

1. **Upload a test file** (e.g., "test.mp4")
2. **Check response** - does it use "test.mp4" or "clip_0"?
3. **Play the video** - does audio match the visuals?
4. **Check console logs** - any filename mismatches?

### Expected Console Output

```
📁 Mapping 2 uploaded files by filename...
📁 Mapped file: vacation.mp4 → blob:http://...
📁 Mapped file: party.mov → blob:http://...
✅ Mapped files: ["vacation.mp4", "party.mov"]

🚀🚀🚀 DATA LOADER STARTING
Using: DYNAMIC backend response

🔍 Processing timeline entry 0:
   filename: vacation.mp4

📹 Video: vacation.mp4 → blob:http://...
✅ Created segment segment-vacation-mp4
```

### Error Output (Wrong Backend)

```
❌ No video file found for "clip_0"
   Backend expects: "clip_0"
   Available uploaded files: ["vacation.mp4", "party.mov"]
   💡 Backend should use actual uploaded filenames, not arbitrary IDs!
```

## Summary Checklist

- [ ] Backend uses actual uploaded filenames (not `clip_0`, `clip_1`, etc.)
- [ ] `timeline[].file` uses actual filename
- [ ] `metadata.results[].clip_id` uses actual filename
- [ ] `clip_id` exactly matches `timeline[].file` (case-sensitive)
- [ ] Timestamps are in milliseconds
- [ ] Timestamps match actual positions in source videos
- [ ] Word-level timestamps are accurate
- [ ] All referenced files were actually uploaded
