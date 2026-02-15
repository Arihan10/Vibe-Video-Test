/**
 * Data Loader
 *
 * Processes reese_recordings.json + timeline.json to generate unified state
 * for the video editor (clips and segments with words).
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

  // Process each timeline entry
  timelineData.timeline.forEach((entry, index) => {
    // Find clip data in reese_recordings
    const clipData = reeseRecordings.results.find(
      (r: any) => r.clip_id === entry.file
    );

    if (!clipData || !clipData.result) {
      console.warn(`Clip data not found for ${entry.file}`);
      return;
    }

    const transcription = clipData.result.transcription;

    // Skip clips with no transcription
    if (!transcription || !transcription.words || transcription.words.length === 0) {
      console.warn(`No transcription for ${entry.file}`);
      return;
    }

    // Extract words in the specified time range
    const wordsInRange = transcription.words.filter(
      (w: any) => w.start >= entry.start && w.end <= entry.end
    );

    if (wordsInRange.length === 0) {
      console.warn(`No words in range for ${entry.file} [${entry.start}-${entry.end}]`);
      return;
    }

    // Calculate duration of this clip
    const duration = (entry.end - entry.start) / 1000; // Convert ms to seconds

    // Convert words to timeline position (ms → seconds, adjust to timeline)
    const words: Word[] = wordsInRange.map((w: any) => ({
      text: w.text,
      start: ((w.start - entry.start) / 1000) + currentTimelinePosition,
      end: ((w.end - entry.start) / 1000) + currentTimelinePosition,
      speaker: w.speaker || 'A'
    }));

    const clipId = `clip-${index}`;
    const segmentId = `segment-${index}`;

    // Get the actual video file for this clip
    const videoFileName = CLIP_TO_VIDEO_MAP[entry.file] || 'IMG_5243.MOV';
    const videoPath = `/videos/${videoFileName}`;

    // Create timeline clip (main layer)
    clips.push({
      id: clipId,
      segmentId: segmentId,
      src: videoPath,
      sourceStart: entry.start / 1000,  // Convert ms to seconds
      sourceEnd: entry.end / 1000,      // Convert ms to seconds
      timelineStart: currentTimelinePosition,
      timelineEnd: currentTimelinePosition + duration,
      layer: 'main',
      zIndex: 0
    });

    // Process overlay (b-roll) if it exists
    if (entry.overlay) {
      const overlayVideoFile = CLIP_TO_VIDEO_MAP[entry.overlay.file] || 'IMG_5243.MOV';
      const overlayVideoPath = `/videos/${overlayVideoFile}`;
      const overlayDuration = (entry.overlay.end - entry.overlay.start) / 1000;
      // Fix: overlay.at is relative to parent clip's timeline start, not absolute
      const overlayTimelineStart = currentTimelinePosition + (entry.overlay.at / 1000);

      const brollClipId = `broll-${brollCounter}`;
      const brollSegmentId = `broll-segment-${brollCounter}`;
      brollCounter++;

      // Create b-roll clip
      clips.push({
        id: brollClipId,
        segmentId: brollSegmentId, // B-roll needs a segment for VideoPreview to render
        src: overlayVideoPath,
        sourceStart: entry.overlay.start / 1000,
        sourceEnd: entry.overlay.end / 1000,
        timelineStart: overlayTimelineStart,
        timelineEnd: overlayTimelineStart + overlayDuration,
        layer: 'broll',
        zIndex: 1
      });

      // Create segment for b-roll (no transcript words)
      segments.push({
        id: brollSegmentId,
        clipId: brollClipId,
        sourceVideo: overlayVideoPath,
        sourceStart: entry.overlay.start / 1000,
        sourceEnd: entry.overlay.end / 1000,
        timelineStart: overlayTimelineStart,
        timelineEnd: overlayTimelineStart + overlayDuration,
        text: '', // B-roll has no transcript
        words: [] // B-roll has no words
      });
    }

    // Create segment with words
    segments.push({
      id: segmentId,
      clipId: clipId,
      sourceVideo: videoPath,
      sourceStart: entry.start / 1000,
      sourceEnd: entry.end / 1000,
      timelineStart: currentTimelinePosition,
      timelineEnd: currentTimelinePosition + duration,
      text: words.map(w => w.text).join(' '),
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
