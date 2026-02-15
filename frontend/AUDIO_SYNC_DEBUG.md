# Audio Sync Debugging Guide

## The Problem

Audio is not synchronized with video during playback because the timestamps in the transcript don't match the actual uploaded video files.

## Root Cause

The application flow is:

1. **User uploads videos** → Files are mapped as `clip_0`, `clip_1`, `clip_2`, etc.
2. **Backend processes videos** → Should return transcription with timestamps matching the uploaded files
3. **Frontend loads data** → Uses timestamps to sync audio with video

**The issue**: If the backend returns static/hardcoded timestamps (like from `backend_response.json`) instead of processing the actual uploaded files, the timestamps won't match the real videos.

## How Timestamps Should Work

### Backend Response Format

```json
{
  "sequencing": {
    "timeline": [
      {
        "file": "video1.mp4",       // ACTUAL FILENAME (not "clip_0"!)
        "transcript": "Hello world",
        "start": 160,               // Milliseconds in SOURCE video
        "end": 3520                 // Milliseconds in SOURCE video
      }
    ]
  },
  "metadata": {
    "results": [
      {
        "clip_id": "video1.mp4",    // MUST MATCH timeline[].file
        "result": {
          "transcription": {
            "words": [
              {
                "text": "Hello",
                "start": 160,       // Milliseconds in SOURCE video
                "end": 840,         // Milliseconds in SOURCE video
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

### Critical Requirements

1. **Use ACTUAL FILENAMES, not arbitrary IDs**:
   - ✅ CORRECT: `"file": "video1.mp4"` (actual uploaded filename)
   - ❌ WRONG: `"file": "clip_0"` (arbitrary index-based ID)

2. **`clip_id` must EXACTLY match `timeline[].file`**:
   - Both should be the actual uploaded filename
   - Case-sensitive! "Video1.mp4" ≠ "video1.mp4"

3. **Timestamps must match actual video content**:
   - If word "Hello" is spoken at 0.16s in `video1.mp4`, `start` should be `160` milliseconds

4. **Frontend maps files by name**:
   - When user uploads "video1.mp4", frontend maps it by that exact filename
   - Backend must use the same filename in its response

## Debugging Steps

### 1. Check Console Logs

Open browser console (F12) and look for:

```
🚀🚀🚀 DATA LOADER STARTING - Backend Response 🚀🚀🚀
Using: DYNAMIC backend response (✅ Good) OR STATIC backend_response.json (⚠️ Problem!)
```

**If you see "STATIC backend_response.json"**:
- Your backend is NOT processing the uploaded files
- Audio will be out of sync unless you uploaded the exact same videos that were used to create `backend_response.json`
- **Fix**: Ensure backend is running and properly handling file uploads

### 2. Verify Segment Timestamps

Look for logs like:

```
✅ Created segment segment-0:
  sourceRange: 0.16s - 3.52s    ← Position in source video
  timelineRange: 0.00s - 3.36s  ← Position on timeline
  duration: 3.36s
  wordCount: 6
```

**Verify**:
- `sourceRange` matches when the words are spoken in your uploaded video
- For example, if "Here at Hack AI" starts at 0.16s in your video, sourceStart should be 0.16s

### 3. Check Audio Playback

During playback, look for:

```
🔊 Audio Playback Debug:
  segmentSourceStart: 0.16
  segmentSourceEnd: 3.52
  calculatedSourceTime: 1.25
  audioCurrentTime: 1.25
  audioDuration: 25.97
```

**Verify**:
- `calculatedSourceTime` is within the video's actual duration
- `audioCurrentTime` matches `calculatedSourceTime` (within 0.1s)
- If `calculatedSourceTime` is beyond `audioDuration`, timestamps are wrong!

### 4. Check File Mapping

Ensure uploaded files are correctly mapped:

```
📁 Mapped file: video1.mp4 → blob:http://localhost:3000/...
📹 Video: video1.mp4 → blob:http://localhost:3000/...
```

**If you see**:
```
❌ No video file found for "video1.mp4"
   Backend expects: "video1.mp4"
   Available uploaded files: ["other.mp4"]
```

This means:
- Backend is returning a filename that wasn't uploaded, OR
- Backend is using wrong filename (typo, case mismatch), OR
- Files weren't uploaded/mapped correctly

**Check**:
1. Are you uploading the files the backend expects?
2. Does the backend return the EXACT filename (case-sensitive)?
3. Are files being mapped correctly? (Look for "📁 Mapped file" logs)

## Common Issues & Fixes

### Issue 1: Backend Returns Static Data
**Symptom**: Console shows "Using: STATIC backend_response.json"

**Fix**:
- Ensure backend server is running at `http://localhost:8000`
- Check `.env.local`: Set `NEXT_PUBLIC_USE_DEV_MODE=false`
- Verify backend `/api/edit` endpoint is working

### Issue 2: Timestamps Don't Match Videos
**Symptom**: Audio plays wrong part of video, or no audio at all

**Fix**:
- Backend must transcribe the ACTUAL uploaded files
- Verify backend receives files correctly (check backend logs)
- Ensure backend returns timestamps matching uploaded video content

### Issue 3: File Mapping Broken
**Symptom**: "No video file found for clip_X"

**Fix**:
- Check that `SimpleUpload.tsx` calls `setFileUrlsFromFiles(fileArray)` before upload
- Verify files are uploaded in correct order (order matters!)
- Check browser console for any file upload errors

## Testing the Fix

1. **Upload a video** with known content
2. **Check console** for "DYNAMIC backend response"
3. **Play the video** and verify audio matches the visuals
4. **Look for debug logs** showing correct timestamps

### Expected Behavior

When working correctly:
- Backend returns fresh transcription for uploaded files
- Console shows "DYNAMIC backend response"
- Segment timestamps match when words are spoken
- Audio plays the correct portion of the source video
- Audio stays in sync during playback

### Warning Signs

If you see:
- "STATIC backend_response.json" → Backend not processing uploads
- SourceTime beyond duration → Timestamps don't match videos
- No audio → File mapping or timestamp issue
- Audio out of sync → Timestamp mismatch

## Code Changes Made

### Changed to Filename-based Mapping
- ✅ **BREAKING CHANGE**: Now uses actual filenames instead of `clip_0`, `clip_1`, etc.
- ✅ Frontend maps uploaded files by their actual name (e.g., "video1.mp4")
- ✅ Backend MUST return actual filenames in response
- ✅ No more arbitrary index-based IDs

### Removed Hardcoding
- ✅ Removed `CLIP_TO_VIDEO_MAP` fallback
- ✅ Now requires actual uploaded files via `getFileUrl(filename)`
- ✅ Fails gracefully with clear error if files missing
- ✅ Returns empty state on initial load (before upload)

### Added Debugging
- ✅ Comprehensive console logging
- ✅ File mapping logs show which files are uploaded
- ✅ Error messages show available vs. expected filenames
- ✅ Warnings when using static data
- ✅ Timestamp validation and reporting
- ✅ Audio playback debugging logs

### Improved Documentation
- ✅ Added filename-based mapping explanation
- ✅ Added timestamp flow explanation
- ✅ Documented how audio sync works
- ✅ Created this debug guide
