# Editor Architecture

## Overview

The video editor uses a **single source of truth** for all data: the Zustand `editorStore`. Both the Timeline and Transcript read from and will write to this store, ensuring perfect synchronization.

## Data Flow

```
timeline.json + reese_recordings.json
           ↓
    data-loader.ts (combines & processes)
           ↓
    editorStore (Zustand) ← SINGLE SOURCE OF TRUTH
           ↓
    ┌──────────────┴──────────────┐
    ↓                              ↓
Timeline (via EditorContext)   Transcript (SegmentDisplay)
```

## Internal JSON Representation

### Core Data Structure (in editorStore)

```typescript
{
  segments: Segment[],  // Transcript data with words
  clips: TimelineClip[], // Timeline visual representation
  duration: number       // Total timeline duration
}
```

### Segment (Transcript Unit)

```typescript
interface Segment {
  id: string;
  type?: 'video' | 'silence' | 'b-roll';
  text: string;          // Full text of segment
  words: Word[];         // Individual words with timestamps
  startTime: number;     // Position on timeline (seconds)
  endTime: number;       // Position on timeline (seconds)
  sourceVideo: string;   // Path to video file
  sourceStart: number;   // Position in source video file
  sourceEnd: number;     // Position in source video file
  clipId: string;        // Reference to timeline clip (1:1)
}
```

### Word

```typescript
interface Word {
  text: string;
  start: number;         // Timeline position (seconds)
  end: number;           // Timeline position (seconds)
  confidence?: number;
  speaker?: string;
}
```

### TimelineClip (Timeline Visual Unit)

```typescript
interface TimelineClip {
  id: string;
  segmentId?: string;    // Reference to segment (1:1)
  src: string;           // Video file path
  sourceStart: number;   // Position in source video
  sourceEnd: number;     // Position in source video
  timelineStart: number; // Position on timeline
  timelineEnd: number;   // Position on timeline
  layer?: string;        // "main" or "broll"
  zIndex?: number;       // Rendering priority
}
```

## Key Relationships

1. **1:1 Segment ↔ Clip**: Each segment has exactly one clip on the timeline
   - `segment.clipId` → `clip.id`
   - `clip.segmentId` → `segment.id`

2. **B-roll clips**: Can exist without segments (no transcript)
   - `clip.segmentId` is undefined
   - `clip.layer === 'broll'`

3. **Timeline positions**: Always in seconds
   - `segment.startTime/endTime`: Where it appears on timeline
   - `word.start/end`: Where word is spoken on timeline
   - These update when segments are reordered

4. **Source positions**: Fixed reference to original video
   - `segment.sourceStart/sourceEnd`: Position in original video file
   - `clip.sourceStart/sourceEnd`: Same, for rendering
   - These NEVER change (even when reordered)

## Store Actions (Ready for Editing)

### Transcript Editing
- ✅ `deleteWord(segmentId, wordIndex)` - Delete single word
- ✅ `deleteMultipleWords(words[])` - Delete multiple words
- ✅ `moveWord(fromSeg, fromIdx, toSeg, toIdx)` - Move word
- ✅ `moveMultipleWords(words[], targetSeg, targetIdx)` - Move multiple words
- ✅ `reorderSegments(fromIndex, toIndex)` - Reorder segments

### Timeline Editing
- ✅ `updateClip(clipId, {timelineStart?, timelineEnd?})` - Resize/move clip
- ✅ `splitClipAtTime(clipId, time)` - Split clip at position
- ✅ `setDuration(duration)` - Update total duration

### Utilities
- ✅ `getSegmentByClipId(clipId)` - Get segment for clip
- ✅ `getClipBySegmentId(segmentId)` - Get clip for segment

## Current Component Integration

### Timeline (`components/timeline/Timeline.tsx`)
- Reads from: `EditorContext` (which wraps `editorStore`)
- Uses: `editData.layers` (derived from clips)
- Status: ✅ **Fully integrated**

### Transcript (`components/SegmentDisplay.tsx`)
- Reads from: `editorStore` directly
- Uses: `segments` (filtered to exclude b-roll)
- Status: ✅ **Fully integrated**

### Video Preview (`components/VideoPreview.tsx`)
- Reads from: `EditorContext`
- Uses: Clips to render correct video at correct time
- Status: ✅ **Fully integrated**

## Future Editing Features (Not Implemented Yet)

When implementing editing:

1. **Transcript word dragging**:
   - Call `moveWord()` or `moveMultipleWords()`
   - Timeline will automatically update via store

2. **Timeline clip manipulation**:
   - Call `updateClip()` for resize/move
   - Call `splitClipAtTime()` for splits
   - Transcript will automatically update via store

3. **Both directions sync automatically**:
   - All components subscribe to same Zustand store
   - Changes in store → instant re-render everywhere

## Important Notes

- **Never modify segments/clips directly** - always use store actions
- **Timeline recalculation** happens automatically in store actions
- **Word timestamps** are recalculated when segments move
- **Source video positions** remain constant (never recalculated)
- **B-roll segments** are filtered out in Transcript display
- **Layer separation** happens in EditorContext conversion

## Data Loader (`lib/data-loader.ts`)

Only runs on initial load:
1. Reads `timeline.json` (structure)
2. Reads `reese_recordings.json` (word timestamps)
3. Combines into `segments` and `clips`
4. Loads into `editorStore`

After initial load, all changes are in-memory via Zustand.
