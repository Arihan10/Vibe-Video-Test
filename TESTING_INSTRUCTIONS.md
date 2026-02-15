# Testing Instructions - Unified State Management

## Quick Verification

The data loader has been tested and verified:
- ✅ 15 clips created from timeline.json
- ✅ 15 segments with words extracted from reese_recordings.json
- ✅ Total duration: 66.74 seconds
- ✅ All timeline entries processed successfully

## Run the Application

```bash
cd frontend
npm run dev
```

Then open http://localhost:3000

## What to Look For

### 1. Console Logs
Open browser console (F12). You should see:
```
📊 Data Loader Results: {
  totalClips: 15,
  totalSegments: 15,
  duration: 66.74,
  firstClip: {...},
  firstSegment: {...}
}
```

### 2. Transcript Panel (Left Side)
- Should display continuous text from all segments
- Words should be clickable
- Current word should highlight in blue during playback
- Hover should show underline
- Top should show "15 segments"

### 3. Timeline (Bottom)
- Should show 15 clip blocks
- Each block should have thumbnails (if generated)
- Total timeline length: ~67 seconds
- Clips should be positioned continuously (no gaps)

### 4. Video Preview (Center)
- Should load video from `/videos/IMG_5243.MOV`
- Video should play correctly
- Scrubbing should update highlighted word

## Interactive Tests

### Test 1: Word Highlighting
1. Click play
2. Watch transcript - current word should highlight in blue
3. Timeline playhead should move in sync

### Test 2: Seek by Clicking Words
1. Click any word in transcript
2. Video should jump to that word's timestamp
3. Timeline playhead should update

### Test 3: Scrub Timeline
1. Drag timeline playhead
2. Transcript should highlight corresponding word
3. Video should show correct frame

## Data Structure Verification

### Check Zustand DevTools (if installed)
1. Install Redux DevTools Extension
2. Look for "EditorStore" in DevTools
3. Inspect state:
   - `segments` array should have 15 items
   - `clips` array should have 15 items
   - `duration` should be ~66.74

### Manual Console Check
```javascript
// In browser console:
window.useEditorStore = require('@/stores/editorStore').useEditorStore;

// Get current state
const state = window.useEditorStore.getState();
console.log('Segments:', state.segments.length);
console.log('Clips:', state.clips.length);
console.log('Duration:', state.duration);
console.log('First segment:', state.segments[0]);
```

## Troubleshooting

### Video doesn't load
- Verify `/videos/IMG_5243.MOV` exists in `frontend/public/videos/`
- Check browser console for 404 errors
- Video path in data-loader.ts line 103: `src: '/videos/IMG_5243.MOV'`

### No words showing in transcript
- Check console for "Data Loader Results" log
- Verify `segments` array is not empty
- Check for errors in data-loader.ts

### Timeline is empty
- Check console for Timeline render logs
- Verify `clips` array has data
- Check Timeline.tsx is using Zustand store

### Words don't highlight during playback
- Verify PlayerContext is providing currentTime
- Check SegmentDisplay.tsx activeTimelineWord calculation
- Ensure word times are in seconds (not milliseconds)

## Expected Timeline Structure

```
Clip 0: 0.00s - 10.16s   (clip_6: "Hey, guys. It's Sunday...")
Clip 1: 10.16s - 12.80s  (clip_6: "Going into this weekend...")
Clip 2: 12.80s - 14.80s  (clip_6: "Build something...")
... (12 more clips)
Clip 14: ~64s - ~67s     (clip_2: final segment)
```

## Success Criteria

✅ Application loads without errors
✅ Console shows "📊 Data Loader Results"
✅ Transcript displays all words
✅ Timeline shows 15 blocks
✅ Video plays from IMG_5243.MOV
✅ Words highlight during playback
✅ Clicking words seeks correctly

## Next Steps After Verification

Once display is working:
1. Enable editing operations in SegmentDisplay.tsx
2. Migrate VideoPreview to use Zustand
3. Remove EditorContext completely
4. Add state persistence (localStorage)
5. Implement video upload with new format
