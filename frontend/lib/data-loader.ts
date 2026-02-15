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
  segmentId: string;
  src: string;
  sourceStart: number;  // Position in source video
  sourceEnd: number;
  timelineStart: number; // Position on timeline
  timelineEnd: number;
}

interface ProjectData {
  clips: TimelineClip[];
  segments: Segment[];
  duration: number;
}

/**
 * Main function to load and process project data
 */
export function loadProjectData(): ProjectData {
  const clips: TimelineClip[] = [];
  const segments: Segment[] = [];
  let currentTimelinePosition = 0;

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

    // Create timeline clip
    clips.push({
      id: clipId,
      segmentId: segmentId,
      src: '/videos/IMG_5243.MOV', // Main video file
      sourceStart: entry.start / 1000,  // Convert ms to seconds
      sourceEnd: entry.end / 1000,      // Convert ms to seconds
      timelineStart: currentTimelinePosition,
      timelineEnd: currentTimelinePosition + duration
    });

    // Create segment with words
    segments.push({
      id: segmentId,
      clipId: clipId,
      sourceVideo: '/videos/IMG_5243.MOV',
      sourceStart: entry.start / 1000,
      sourceEnd: entry.end / 1000,
      timelineStart: currentTimelinePosition,
      timelineEnd: currentTimelinePosition + duration,
      text: words.map(w => w.text).join(' '),
      words
    });

    currentTimelinePosition += duration;
  });

  console.log('📊 Data Loader Results:', {
    totalClips: clips.length,
    totalSegments: segments.length,
    duration: currentTimelinePosition,
    firstClip: clips[0],
    firstSegment: segments[0]
  });

  return {
    clips,
    segments,
    duration: currentTimelinePosition
  };
}
