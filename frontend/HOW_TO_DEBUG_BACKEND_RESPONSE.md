# How to Debug Backend Response

## Quick Start

1. **Upload videos** in the app
2. **Open Browser Console** (F12 or Cmd+Option+I on Mac)
3. **Look for the green section** with the heading "🎯 BACKEND RESPONSE RECEIVED"

## What You'll See

### When Upload Succeeds

You'll see **TWO** JSON outputs:

#### 1. Immediate Response (Green Border)
```
════════════════════════════════════════════════════════════════
🎯 BACKEND RESPONSE RECEIVED (from /api/edit)
════════════════════════════════════════════════════════════════
Response Summary:
  - Timeline entries: 6
  - Metadata results: 2
  - Successful clips: 2
  - Failed clips: 0

📄 Full Response JSON:
{
  "sequencing": {
    "final_transcript": "...",
    "timeline": [...]
  },
  "metadata": {
    "results": [...]
  }
}
════════════════════════════════════════════════════════════════
```

#### 2. Data Loader Processing (Cyan Border)
```
════════════════════════════════════════════════════════════════
📥 FULL BACKEND RESPONSE JSON
════════════════════════════════════════════════════════════════
{
  "sequencing": {...},
  "metadata": {...}
}
════════════════════════════════════════════════════════════════
```

## How to Copy the JSON

### Method 1: Quick Copy (Recommended)
```javascript
// In console, run:
copy(JSON.stringify(window.__latestBackendResponse, null, 2))
```

### Method 2: Store as Global Variable
1. Right-click on the object in console
2. Select "Store as global variable"
3. It will create `temp1` (or similar)
4. Run: `copy(JSON.stringify(temp1, null, 2))`

### Method 3: Manual Copy
1. Click the object in console to expand it
2. Right-click → "Copy object"
3. Paste into a text editor

## What to Look For

### 1. Check Filenames
```json
{
  "sequencing": {
    "timeline": [
      {
        "file": "video1.mp4",  // ✅ Should be actual filename
        // NOT "clip_0" ❌
      }
    ]
  }
}
```

### 2. Check Timeline Entries
Each entry should have:
```json
{
  "file": "video1.mp4",        // Actual uploaded filename
  "transcript": "Text here",   // What was said
  "start": 160,                // Milliseconds (0.16s)
  "end": 3520,                 // Milliseconds (3.52s)
  "effects": null,
  "overlay": null              // Or overlay object
}
```

### 3. Check Metadata Results
```json
{
  "metadata": {
    "results": [
      {
        "clip_id": "video1.mp4",  // Must match timeline[].file
        "success": true,
        "error": null,
        "result": {
          "transcription": {
            "words": [
              {
                "text": "Hello",
                "start": 160,     // Milliseconds
                "end": 840,       // Milliseconds
                "speaker": "A"
              }
            ]
          }
        }
      }
    ]
  }
}
```

### 4. Verify Timestamp Ranges
Check that:
- `timeline[].start < timeline[].end` (start is before end)
- `words[].start < words[].end` (word start before end)
- Words within `timeline[].start` to `timeline[].end` range
- Timestamps are in milliseconds (not seconds!)

## Common Issues

### Issue 1: Using clip_0 Instead of Filename
❌ **Wrong:**
```json
{
  "file": "clip_0",
  "clip_id": "clip_0"
}
```

✅ **Correct:**
```json
{
  "file": "vacation.mp4",
  "clip_id": "vacation.mp4"
}
```

### Issue 2: Timestamps in Seconds (Should be Milliseconds)
❌ **Wrong:**
```json
{
  "start": 0.16,    // Wrong! Should be 160
  "end": 3.52       // Wrong! Should be 3520
}
```

✅ **Correct:**
```json
{
  "start": 160,     // Milliseconds
  "end": 3520       // Milliseconds
}
```

### Issue 3: Mismatched clip_id and file
❌ **Wrong:**
```json
{
  "timeline": [{"file": "video1.mp4"}],
  "results": [{"clip_id": "clip_0"}]  // Doesn't match!
}
```

✅ **Correct:**
```json
{
  "timeline": [{"file": "video1.mp4"}],
  "results": [{"clip_id": "video1.mp4"}]  // Matches!
}
```

### Issue 4: Words Outside Timeline Range
❌ **Wrong:**
```json
{
  "timeline": [{
    "start": 1000,
    "end": 2000
  }],
  "words": [
    {"start": 500, "end": 800}  // Outside range! Won't be used
  ]
}
```

✅ **Correct:**
```json
{
  "timeline": [{
    "start": 1000,
    "end": 2000
  }],
  "words": [
    {"start": 1100, "end": 1400}  // Inside range ✓
  ]
}
```

## Saving the Response

To save the JSON to a file:

1. Copy using one of the methods above
2. Create a new file `backend_response_debug.json`
3. Paste and save
4. Share this file for debugging

Or use this console command:
```javascript
// Download as file
const blob = new Blob([JSON.stringify(window.__latestBackendResponse, null, 2)], {type: 'application/json'});
const url = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url;
a.download = 'backend_response_' + new Date().toISOString() + '.json';
a.click();
```

## Understanding the Timeline Flow

```
Backend Returns:
  File: "video1.mp4"
  Timeline entry: start=160ms, end=3520ms (3.36s duration)
  Words: [
    {text: "Hello", start: 160, end: 840},
    {text: "world", start: 840, end: 1520}
  ]

Data Loader Processes:
  ✓ Finds file "video1.mp4" in uploaded files
  ✓ Extracts words in range [160, 3520]
  ✓ Converts to seconds: 0.16s - 3.52s
  ✓ Places on timeline at position 0.00s - 3.36s
  ✓ Next clip starts at 3.36s

Result:
  Sequential clips on timeline, no overlaps
  Audio plays from correct source positions
```

## Next Steps

After copying the JSON:
1. Check if filenames match your uploaded files
2. Verify timestamps are in milliseconds
3. Ensure clip_id matches timeline file references
4. Share the JSON if you need help debugging
