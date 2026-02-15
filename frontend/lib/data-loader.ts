/**
 * Data Loader
 *
 * Processes timeline.json (new format) + reese_recordings.json (word timestamps)
 * to generate unified state for the video editor.
 */

import reeseRecordings from '@/lib/reese_recordings.json';
import timelineData from '@/lib/timeline.json';

interface Word {
  text: string;
  start: number; // seconds (timeline position)
  end: number;   // seconds (timeline position)
  speaker?: string;
}

interface Segment {
  id: string;
  clipId: string;
  sourceVideo: string;
  sourceStart: number;  // Position in source video (seconds)
  sourceEnd: number;    // Position in source video (seconds)
  timelineStart: number; // Position on timeline (seconds)
  timelineEnd: number;   // Position on timeline (seconds)
  text: string;
  words: Word[];
  parentSegmentId?: string; // For b-roll: which main segment it belongs to
  offsetFromParent?: number; // For b-roll: offset in seconds from parent segment start
  thumbnails?: string[]; // Array of thumbnail data URLs
}

interface TimelineClip {
  id: string;
  segmentId?: string;   // Optional - b-roll clips don't have segments
  src: string;
  sourceStart: number;  // Position in source video
  sourceEnd: number;
  timelineStart: number; // Position on timeline
  timelineEnd: number;
  layer?: string;       // Optional - "main" or "broll"
  zIndex?: number;      // Optional - rendering priority (higher = on top)
  parentSegmentId?: string; // For b-roll: which main segment it belongs to
}

interface ProjectData {
  clips: TimelineClip[];
  segments: Segment[];
  duration: number;
}

// Mapping of clip IDs to video files
const CLIP_TO_VIDEO_MAP: Record<string, string> = {
  'clip_0': 'IMG_5258.MOV',
  'clip_1': 'IMG_5256.MOV',
  'clip_2': 'IMG_5253.MOV',
  'clip_3': 'IMG_5252.MOV',
  'clip_4': 'IMG_5248.MOV',
  'clip_5': 'IMG_5247.MOV',
  'clip_6': 'IMG_5245.MOV',
  'clip_7': 'IMG_5244.MOV',
  'clip_8': 'IMG_5243.MOV',
};

/**
 * Main function to load and process project data
 */
export function loadProjectData(): ProjectData {
  const clips: TimelineClip[] = [];
  const segments: Segment[] = [];
  let currentTimelinePosition = 0;
  let brollCounter = 0; // Counter for b-roll clip IDs

  // Process each timeline entry from timeline.json
  timelineData.timeline.forEach((entry: any, index: number) => {
    const segmentId = entry.segment; // e.g., "clip_6"
    const text = entry.text;
    const startTime = entry.in.time; // milliseconds
    const endTime = entry.out.time; // milliseconds

    // Find the corresponding clip data in reese_recordings.json
    const clipData = reeseRecordings.results.find(
      (r: any) => r.clip_id === segmentId
    );

    if (!clipData || !clipData.result) {
      console.warn(`Clip data not found for ${segmentId}`);
      return;
    }

    const transcription = clipData.result.transcription;

    // Skip clips with no transcription
    if (!transcription || !transcription.words || transcription.words.length === 0) {
      console.warn(`No transcription for ${segmentId}`);
      return;
    }

    // Extract words in the specified time range
    const wordsInRange = transcription.words.filter(
      (w: any) => w.start >= startTime && w.end <= endTime
    );

    if (wordsInRange.length === 0) {
      console.warn(`No words in range for ${segmentId} [${startTime}-${endTime}]`);
      return;
    }

    // Calculate duration of this segment
    const duration = (endTime - startTime) / 1000; // Convert ms to seconds

    // Convert words to timeline position (ms → seconds, adjust to timeline)
    const words: Word[] = wordsInRange.map((w: any) => ({
      text: w.text,
      start: ((w.start - startTime) / 1000) + currentTimelinePosition,
      end: ((w.end - startTime) / 1000) + currentTimelinePosition,
      speaker: w.speaker || 'A'
    }));

    const clipId = `clip-${index}`;
    const segmentIdStr = `segment-${index}`;

    // Get the actual video file for this clip
    const videoFileName = CLIP_TO_VIDEO_MAP[segmentId] || 'IMG_5243.MOV';
    const videoPath = `/videos/${videoFileName}`;

    // Create timeline clip (main layer)
    clips.push({
      id: clipId,
      segmentId: segmentIdStr,
      src: videoPath,
      sourceStart: startTime / 1000,  // Convert ms to seconds
      sourceEnd: endTime / 1000,      // Convert ms to seconds
      timelineStart: currentTimelinePosition,
      timelineEnd: currentTimelinePosition + duration,
      layer: 'main',
      zIndex: 0
    });

    // Process overlay (b-roll) if it exists
    if (entry.overlay) {
      const overlaySegmentId = entry.overlay.segment;
      const overlayVideoFile = CLIP_TO_VIDEO_MAP[overlaySegmentId] || 'IMG_5243.MOV';
      const overlayVideoPath = `/videos/${overlayVideoFile}`;
      const overlayStartTime = entry.overlay.in; // milliseconds
      const overlayEndTime = entry.overlay.out; // milliseconds
      const overlayDuration = (overlayEndTime - overlayStartTime) / 1000;

      // overlay.at.time is the absolute time in the source video where the overlay should appear
      // We need to convert this to a timeline position relative to the current segment
      const overlayAtTime = entry.overlay.at.time; // milliseconds in source video
      const overlayOffsetFromSegmentStart = overlayAtTime - startTime;
      const overlayTimelineStart = currentTimelinePosition + (overlayOffsetFromSegmentStart / 1000);

      const brollClipId = `broll-${brollCounter}`;
      const brollSegmentId = `broll-segment-${brollCounter}`;
      brollCounter++;

      // Create b-roll clip (with parent segment reference)
      clips.push({
        id: brollClipId,
        segmentId: brollSegmentId, // B-roll needs a segment for VideoPreview to render
        src: overlayVideoPath,
        sourceStart: overlayStartTime / 1000,
        sourceEnd: overlayEndTime / 1000,
        timelineStart: overlayTimelineStart,
        timelineEnd: overlayTimelineStart + overlayDuration,
        layer: 'broll',
        zIndex: 1,
        parentSegmentId: segmentIdStr // Track which main segment this b-roll belongs to
      });

      // Create segment for b-roll (no transcript words)
      segments.push({
        id: brollSegmentId,
        clipId: brollClipId,
        sourceVideo: overlayVideoPath,
        sourceStart: overlayStartTime / 1000,
        sourceEnd: overlayEndTime / 1000,
        timelineStart: overlayTimelineStart,
        timelineEnd: overlayTimelineStart + overlayDuration,
        text: '', // B-roll has no transcript
        words: [], // B-roll has no words
        parentSegmentId: segmentIdStr, // Track which main segment this b-roll belongs to
        offsetFromParent: overlayOffsetFromSegmentStart / 1000 // Store the offset in seconds
      });
    }

    // Create segment with words
    segments.push({
      id: segmentIdStr,
      clipId: clipId,
      sourceVideo: videoPath,
      sourceStart: startTime / 1000,
      sourceEnd: endTime / 1000,
      timelineStart: currentTimelinePosition,
      timelineEnd: currentTimelinePosition + duration,
      text: text,
      words
    });

    currentTimelinePosition += duration;
  });

  const mainClips = clips.filter(c => c.layer === 'main');
  const brollClips = clips.filter(c => c.layer === 'broll');

  console.log('📊 Data Loader Results:', {
    totalClips: clips.length,
    mainClips: mainClips.length,
    brollClips: brollClips.length,
    totalSegments: segments.length,
    duration: currentTimelinePosition,
    videoFiles: [...new Set(clips.map(c => c.src))],
    firstClip: clips[0],
    firstBrollClip: brollClips[0] || null,
    firstSegment: segments[0]
  });

  return {
    clips,
    segments,
    duration: currentTimelinePosition
  };
}
