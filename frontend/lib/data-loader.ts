/**
 * Data Loader
 *
 * Processes backend response (sequencing + metadata) to generate unified state for the video editor.
 *
 * CRITICAL: Filename-based Mapping & Timestamp Flow
 * ==================================================
 *
 * 1. User uploads videos → Mapped by ACTUAL FILENAME (e.g., "video1.mp4", "clip.mov")
 *    - Frontend: setFileUrl("video1.mp4", blobUrl)
 *
 * 2. Backend processes each video and returns:
 *    - sequencing.timeline[].file: ACTUAL FILENAME (e.g., "video1.mp4")
 *    - sequencing.timeline[].start/end: Time range in SOURCE VIDEO (milliseconds)
 *    - metadata.results[].clip_id: ACTUAL FILENAME (must match timeline[].file)
 *    - metadata.results[].transcription.words[].start/end: Word positions (milliseconds)
 *
 * 3. This data-loader converts to editor format:
 *    - segment.sourceStart/sourceEnd: Position in SOURCE VIDEO (seconds)
 *    - segment.timelineStart/timelineEnd: Position on TIMELINE (seconds, continuous)
 *    - word.sourceStart/sourceEnd: Position in SOURCE VIDEO (seconds)
 *    - word.start/end: Position on TIMELINE (seconds)
 *
 * 4. Audio playback uses:
 *    - segment.sourceStart/sourceEnd to seek the correct portion of the source video
 *    - The timestamps MUST match the actual uploaded video files!
 *
 * IMPORTANT:
 * - Backend MUST use actual uploaded filenames, NOT arbitrary IDs like "clip_0"
 * - If backend returns wrong filenames, frontend won't find the blob URLs
 * - If backend returns wrong timestamps, audio will be out of sync!
 */

import staticBackendResponse from '@/lib/backend_response.json';
import { getFileUrl, getAllMappedFiles } from '@/lib/file-mapping';
import { storeOriginalResponse } from '@/lib/timeline-state';

// Backend response structure
export interface BackendResponse {
  sequencing: {
    final_transcript: string;
    timeline: Array<{
      file: string; // IMPORTANT: Should be actual filename (e.g., "video1.mp4"), NOT arbitrary ID like "clip_0"
      transcript: string;
      start: number; // Milliseconds in source video
      end: number; // Milliseconds in source video
      effects?: any;
      overlay?: {
        file: string; // IMPORTANT: Should be actual filename
        start: number; // Milliseconds in source video
        end: number; // Milliseconds in source video
        at: number; // Milliseconds - when overlay appears
      };
    }>;
  };
  metadata: {
    total_clips: number;
    successful: number;
    failed: number;
    results: Array<{
      clip_id: string; // IMPORTANT: Should match filename used in timeline[].file
      success: boolean;
      error: string | null;
      result: {
        transcription: {
          words: Array<{
            text: string;
            start: number; // Milliseconds in source video
            end: number; // Milliseconds in source video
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

// No hardcoded mapping - all video URLs come from uploaded files via getFileUrl()

/**
 * Main function to load and process project data
 * @param dynamicResponse Optional backend response to use instead of static JSON
 */
export function loadProjectData(dynamicResponse?: BackendResponse): ProjectData {
  // Use dynamic response if provided, otherwise fall back to static JSON
  const backendResponse = dynamicResponse || staticBackendResponse;
  
  // Store the original response for AI reconstruction
  if (dynamicResponse) {
    storeOriginalResponse(dynamicResponse);
  }

  console.log('🚀🚀🚀 DATA LOADER STARTING - Backend Response 🚀🚀🚀');
  console.log('Using:', dynamicResponse ? 'DYNAMIC backend response' : 'STATIC backend_response.json');
  console.log('Timeline entries to process:', backendResponse.sequencing.timeline.length);

  // ============================================================================
  // FULL BACKEND RESPONSE JSON LOGGER
  // ============================================================================
  console.log('%c════════════════════════════════════════════════════════════════', 'color: cyan; font-weight: bold');
  console.log('%c📥 FULL BACKEND RESPONSE JSON', 'color: cyan; font-weight: bold; font-size: 14px');
  console.log('%c════════════════════════════════════════════════════════════════', 'color: cyan; font-weight: bold');
  console.log(JSON.stringify(backendResponse, null, 2));
  console.log('%c════════════════════════════════════════════════════════════════', 'color: cyan; font-weight: bold');

  // Make it easy to access the JSON
  console.log('%c💾 TO COPY THIS JSON:', 'color: green; font-weight: bold; font-size: 12px');
  console.log('%c1. Right-click the object below → "Store as global variable"', 'color: green');
  console.log('%c2. Then run: copy(temp1) to copy to clipboard', 'color: green');
  console.log('%c3. Or run: JSON.stringify(temp1, null, 2) to see formatted', 'color: green');
  console.log('👉', backendResponse);
  console.log('%c════════════════════════════════════════════════════════════════', 'color: cyan; font-weight: bold');

  // Quick copy helper (works in modern browsers)
  if (typeof window !== 'undefined') {
    (window as any).__latestBackendResponse = backendResponse;
    console.log('%c✨ Quick access: window.__latestBackendResponse', 'color: yellow; font-weight: bold');
    console.log('%c   Run in console: copy(JSON.stringify(window.__latestBackendResponse, null, 2))', 'color: yellow');
  }

  // Critical validation: Check if we're using static data
  if (!dynamicResponse) {
    console.warn('⚠️⚠️⚠️ WARNING: Using STATIC backend_response.json!');
    console.warn('⚠️ This is likely because no files have been uploaded yet, or backend is not running.');
    console.warn('⚠️ Upload videos to load real data.');

    // Return empty state when no files uploaded
    return {
      clips: [],
      segments: [],
      duration: 0
    };
  }

  const clips: TimelineClip[] = [];
  const segments: Segment[] = [];
  let currentTimelinePosition = 0;
  let brollCounter = 0; // Counter for b-roll clip IDs

  // Process each timeline entry from backend response
  backendResponse.sequencing.timeline.forEach((entry: any, index: number) => {
    const filename = entry.file; // e.g., "video1.mp4" (actual filename, not "clip_0")
    const text = entry.transcript;
    const startTime = entry.start; // milliseconds in source video
    const endTime = entry.end; // milliseconds in source video

    // Skip entries without required fields
    if (!filename) {
      console.warn(`⚠️ Skipping entry ${index}: no filename`);
      return;
    }

    if (!text) {
      console.warn(`⚠️ Skipping entry ${index} (${filename}): no transcript text`);
      return;
    }

    console.log(`🔍 Processing timeline entry ${index}:`, {
      filename,
      text: text.substring(0, 30) + '...',
      startTime,
      endTime,
      hasOverlay: !!entry.overlay
    });

    // Find the corresponding clip data in backend response metadata
    // Backend should use actual filename as clip_id
    const clipData = backendResponse.metadata.results.find(
      (r: any) => r.clip_id === filename
    );

    if (!clipData || !clipData.result) {
      console.error(`❌ Clip data not found for ${filename}`);
      return;
    }

    const transcription = clipData.result.transcription;

    // Skip clips with no transcription
    if (!transcription || !transcription.words || transcription.words.length === 0) {
      console.warn(`No transcription for ${filename}`);
      return;
    }

    // Extract words in the specified time range
    const wordsInRange = transcription.words.filter(
      (w: any) => w.start >= startTime && w.end <= endTime
    );

    console.log(`  ✓ Found ${wordsInRange.length} words in range [${startTime}-${endTime}]`,
                wordsInRange.slice(0, 3).map((w: any) => w.text));

    if (wordsInRange.length === 0) {
      console.error(`❌ No words in range for ${filename} [${startTime}-${endTime}]`);
      return;
    }

    // Calculate duration of this segment
    const duration = (endTime - startTime) / 1000; // Convert ms to seconds

    // Convert words to timeline position (ms → seconds, adjust to timeline)
    // sourceStart/sourceEnd should be the ACTUAL position in the source video file
    const words: Word[] = wordsInRange.map((w: any) => ({
      text: w.text,
      // Timeline position: relative to timeline start
      start: ((w.start - startTime) / 1000) + currentTimelinePosition,
      end: ((w.end - startTime) / 1000) + currentTimelinePosition,
      // Source position: actual position in the source video file
      // These are already in milliseconds from the transcription and represent absolute positions
      sourceStart: w.start / 1000,
      sourceEnd: w.end / 1000,
      speaker: w.speaker || 'A'
    }));

    console.log(`  ✓ Created ${words.length} words. First/Last word:`, {
      first: { text: words[0]?.text, timelineStart: words[0]?.start, sourceStart: words[0]?.sourceStart },
      last: { text: words[words.length-1]?.text, timelineStart: words[words.length-1]?.start, sourceStart: words[words.length-1]?.sourceStart }
    });

    // Use filename-based IDs with index to ensure uniqueness
    // Each timeline entry gets a unique ID even if from the same video file
    const clipId = `clip-${filename.replace(/[^a-zA-Z0-9]/g, '-')}-${index}`;
    const segmentIdStr = `segment-${filename.replace(/[^a-zA-Z0-9]/g, '-')}-${index}`;

    // Get the video file URL from uploaded files (mapped by actual filename)
    const videoPath = getFileUrl(filename);

    if (!videoPath) {
      const availableFiles = getAllMappedFiles();
      console.error(`❌ No video file found for "${filename}". Make sure files are uploaded correctly.`);
      console.error(`   Backend expects: "${filename}"`);
      console.error(`   Available uploaded files:`, availableFiles.length > 0 ? availableFiles : 'NONE');
      console.error(`   💡 Backend should use actual uploaded filenames, not arbitrary IDs!`);
      return;
    }

    console.log(`  📹 Video: ${filename} → ${videoPath.substring(0, 50)}...`);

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
      const overlayFilename = entry.overlay.file; // Should be actual filename

      // Get overlay video URL from uploaded files
      const overlayVideoPath = getFileUrl(overlayFilename);

      if (!overlayVideoPath) {
        console.error(`❌ No video file found for overlay "${overlayFilename}"`);
        console.error(`   Available files:`, getAllMappedFiles());
        // Continue without b-roll rather than failing completely
      } else {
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
    }

    // Create segment with words
    const newSegment = {
      id: segmentIdStr,
      clipId: clipId,
      sourceVideo: videoPath,
      sourceStart: startTime / 1000,
      sourceEnd: endTime / 1000,
      timelineStart: currentTimelinePosition,
      timelineEnd: currentTimelinePosition + duration,
      text: text,
      words
    };

    console.log(`  ✅ Created segment ${segmentIdStr}:`, {
      sourceRange: `${newSegment.sourceStart.toFixed(2)}s - ${newSegment.sourceEnd.toFixed(2)}s`,
      timelineRange: `${newSegment.timelineStart.toFixed(2)}s - ${newSegment.timelineEnd.toFixed(2)}s`,
      duration: duration.toFixed(2) + 's',
      wordCount: words.length,
      videoPath: videoPath.substring(0, 40) + '...',
      currentTimelinePosition: currentTimelinePosition.toFixed(2) + 's'
    });

    segments.push(newSegment);

    const previousPosition = currentTimelinePosition;
    currentTimelinePosition += duration;
    console.log(`  ⏭️  Timeline position: ${previousPosition.toFixed(2)}s → ${currentTimelinePosition.toFixed(2)}s (added ${duration.toFixed(2)}s)`);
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

  // Detailed timeline position logging
  console.log('📊 TIMELINE POSITIONS (should be sequential, not overlapping):');
  mainClips.forEach((clip, i) => {
    console.log(`  Clip ${i}: ${clip.timelineStart.toFixed(2)}s → ${clip.timelineEnd.toFixed(2)}s (duration: ${(clip.timelineEnd - clip.timelineStart).toFixed(2)}s)`);
  });

  // Check for overlapping clips (bug indicator)
  let hasOverlaps = false;
  for (let i = 0; i < mainClips.length - 1; i++) {
    const current = mainClips[i];
    const next = mainClips[i + 1];
    if (current.timelineEnd > next.timelineStart) {
      console.error(`⚠️ OVERLAP DETECTED: Clip ${i} ends at ${current.timelineEnd}s but Clip ${i+1} starts at ${next.timelineStart}s`);
      hasOverlaps = true;
    }
  }

  if (hasOverlaps) {
    console.error('❌ Timeline has overlapping clips! This will cause choppy playback.');
  } else {
    console.log('✅ Timeline clips are sequential (no overlaps)');
  }

  if (segments.length === 0) {
    console.error('❌ NO SEGMENTS WERE CREATED! Check the timeline processing above.');
  }

  return {
    clips,
    segments,
    duration: currentTimelinePosition
  };
}
