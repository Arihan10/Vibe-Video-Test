/**
 * Data Loader
 *
 * Processes backend response (sequencing + metadata)
 * to generate unified state for the video editor.
 */

import staticBackendResponse from '@/lib/backend_response.json';
import { getFileUrl } from '@/lib/file-mapping';

// Backend response structure
export interface BackendResponse {
  sequencing: {
    final_transcript: string;
    timeline: Array<{
      file: string;
      transcript: string;
      start: number;
      end: number;
      effects?: any;
      overlay?: {
        file: string;
        start: number;
        end: number;
        at: number;
      };
    }>;
  };
  metadata: {
    total_clips: number;
    successful: number;
    failed: number;
    results: Array<{
      clip_id: string;
      success: boolean;
      error: string | null;
      result: {
        transcription: {
          words: Array<{
            text: string;
            start: number;
            end: number;
            speaker: string;
          }>;
        };
      };
    }>;
  };
}

interface Word {
  text: string;
  start: number; // seconds (timeline position)
  end: number;   // seconds (timeline position)
  sourceStart: number; // seconds (position in source video)
  sourceEnd: number;   // seconds (position in source video)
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

// Mapping of clip IDs to video files (user-specified order)
const CLIP_TO_VIDEO_MAP: Record<string, string> = {
  'clip_0': 'IMG_7398.MOV', // 25.97s
  'clip_1': 'IMG_7403.MOV', // 15.17s
  'clip_2': 'IMG_7405.MOV', // 7.4s
  'clip_3': 'IMG_7402.MOV', // 7.1s
  'clip_4': 'IMG_7399.MOV', // 6.13s
  'clip_5': 'IMG_7404.MOV', // 4.7s
  'clip_6': 'IMG_7397.MOV', // 3.8s
  'clip_7': 'IMG_7401.MOV', // 3.6s
  'clip_8': 'IMG_7400.MOV', // 3.77s
};

/**
 * Main function to load and process project data
 * @param dynamicResponse Optional backend response to use instead of static JSON
 */
export function loadProjectData(dynamicResponse?: BackendResponse): ProjectData {
  // Use dynamic response if provided, otherwise fall back to static JSON
  const backendResponse = dynamicResponse || staticBackendResponse;

  console.log('🚀🚀🚀 DATA LOADER STARTING - Backend Response 🚀🚀🚀');
  console.log('Using:', dynamicResponse ? 'DYNAMIC backend response' : 'STATIC backend_response.json');
  console.log('Timeline entries to process:', backendResponse.sequencing.timeline.length);

  const clips: TimelineClip[] = [];
  const segments: Segment[] = [];
  let currentTimelinePosition = 0;
  let brollCounter = 0; // Counter for b-roll clip IDs

  // Process each timeline entry from backend response
  backendResponse.sequencing.timeline.forEach((entry: any, index: number) => {
    const fileId = entry.file; // e.g., "clip_3"
    const text = entry.transcript;
    const startTime = entry.start; // milliseconds in source video
    const endTime = entry.end; // milliseconds in source video

    // Skip entries without required fields
    if (!fileId) {
      console.warn(`⚠️ Skipping entry ${index}: no file ID`);
      return;
    }

    if (!text) {
      console.warn(`⚠️ Skipping entry ${index} (${fileId}): no transcript text`);
      return;
    }

    console.log(`🔍 Processing timeline entry ${index}:`, {
      fileId,
      text: text.substring(0, 30) + '...',
      startTime,
      endTime,
      hasOverlay: !!entry.overlay
    });

    // Find the corresponding clip data in backend_response.json metadata
    const clipData = backendResponse.metadata.results.find(
      (r: any) => r.clip_id === fileId
    );

    if (!clipData || !clipData.result) {
      console.error(`❌ Clip data not found for ${fileId}`);
      return;
    }

    const transcription = clipData.result.transcription;

    // Skip clips with no transcription
    if (!transcription || !transcription.words || transcription.words.length === 0) {
      console.warn(`No transcription for ${fileId}`);
      return;
    }

    // Extract words in the specified time range
    const wordsInRange = transcription.words.filter(
      (w: any) => w.start >= startTime && w.end <= endTime
    );

    console.log(`  ✓ Found ${wordsInRange.length} words in range [${startTime}-${endTime}]`,
                wordsInRange.slice(0, 3).map((w: any) => w.text));

    if (wordsInRange.length === 0) {
      console.error(`❌ No words in range for ${fileId} [${startTime}-${endTime}]`);
      return;
    }

    // Calculate duration of this segment
    const duration = (endTime - startTime) / 1000; // Convert ms to seconds

    // Convert words to timeline position (ms → seconds, adjust to timeline)
    const words: Word[] = wordsInRange.map((w: any) => ({
      text: w.text,
      start: ((w.start - startTime) / 1000) + currentTimelinePosition,
      end: ((w.end - startTime) / 1000) + currentTimelinePosition,
      sourceStart: w.start / 1000, // Original position in source video (seconds)
      sourceEnd: w.end / 1000,     // Original position in source video (seconds)
      speaker: w.speaker || 'A'
    }));

    console.log(`  ✓ Created ${words.length} words. First word:`, {
      text: words[0]?.text,
      timelineStart: words[0]?.start,
      sourceStart: words[0]?.sourceStart
    });

    const clipId = `clip-${index}`;
    const segmentIdStr = `segment-${index}`;

    // Get the actual video file for this clip
    // First try to get dynamically uploaded file URL
    const dynamicVideoUrl = getFileUrl(fileId);
    let videoPath: string;

    if (dynamicVideoUrl) {
      videoPath = dynamicVideoUrl;
      console.log(`  📹 Video: ${fileId} → Dynamic upload (blob URL)`);
    } else {
      // Fall back to static video files
      const videoFileName = CLIP_TO_VIDEO_MAP[fileId] || 'IMG_7397.MOV';
      videoPath = `/videos/${videoFileName}`;
      console.log(`  📹 Video: ${fileId} → ${videoFileName}`);
    }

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
      const overlayFileId = entry.overlay.file;

      // Get overlay video URL (dynamic or static)
      const dynamicOverlayUrl = getFileUrl(overlayFileId);
      let overlayVideoPath: string;

      if (dynamicOverlayUrl) {
        overlayVideoPath = dynamicOverlayUrl;
      } else {
        const overlayVideoFile = CLIP_TO_VIDEO_MAP[overlayFileId] || 'IMG_7397.MOV';
        overlayVideoPath = `/videos/${overlayVideoFile}`;
      }

      const overlayStartTime = entry.overlay.start; // milliseconds
      const overlayEndTime = entry.overlay.end; // milliseconds
      const overlayDuration = (overlayEndTime - overlayStartTime) / 1000;

      // overlay.at is the absolute time in the source video where the overlay should appear
      // We need to convert this to a timeline position relative to the current segment
      const overlayAtTime = entry.overlay.at; // milliseconds in source video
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
    firstSegment: segments[0],
    allSegmentIds: segments.map(s => s.id)
  });

  if (segments.length === 0) {
    console.error('❌ NO SEGMENTS WERE CREATED! Check the timeline processing above.');
  }

  return {
    clips,
    segments,
    duration: currentTimelinePosition
  };
}
