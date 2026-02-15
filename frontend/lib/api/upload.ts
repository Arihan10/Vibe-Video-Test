/**
 * Video Upload API
 *
 * Handles uploading videos to the backend /api/edit endpoint
 * and converting the response to the frontend editor format.
 */

import type { EditData, Layer, Clip, Segment } from '@/lib/types';

// Backend API URL
const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8000';

/**
 * Backend response types
 */
interface EditorWord {
  w: string;  // word text
  s: number;  // start time in milliseconds
  e: number;  // end time in milliseconds
}

interface EditorSegment {
  type: 'A-ROLL' | 'B-ROLL';
  start: number;  // milliseconds
  end: number;    // milliseconds
  visual: string;
  transcript: string | null;
  words: EditorWord[];
}

interface EditorClip {
  id: string;
  file: string;
  summary: string;
  segments: EditorSegment[];
}

interface OverlayEffect {
  file: string;
  start: number;
  end: number;
  at: number;
}

interface VisualEffect {
  type: 'zoom' | 'zoom_hold';
  at: number;
  word: string;
  scale: number;
  duration: number;
}

interface TimelineEntry {
  file: string;
  transcript: string;
  start: number;
  end: number;
  effects?: VisualEffect[];
  overlay?: OverlayEffect;
}

interface SequencingResult {
  final_transcript: string;
  timeline: TimelineEntry[];
}

interface EditResult {
  sequencing: SequencingResult;
  metadata: {
    clips: EditorClip[];
  };
}

/**
 * Upload videos to backend for editing
 */
export async function uploadVideosForEditing(
  files: File[],
  onProgress?: (progress: number, message: string) => void
): Promise<EditData> {
  if (files.length === 0) {
    throw new Error('No files provided');
  }

  onProgress?.(0, 'Preparing upload...');

  // Create FormData with all files
  const formData = new FormData();
  files.forEach(file => {
    formData.append('files', file);
  });

  onProgress?.(0.1, 'Uploading videos...');

  // Upload to backend
  const response = await fetch(`${BACKEND_URL}/api/edit`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Upload failed: ${error}`);
  }

  onProgress?.(0.5, 'Processing videos...');

  const result: EditResult = await response.json();

  onProgress?.(0.8, 'Converting to editor format...');

  // Convert backend format to frontend EditData
  const editData = convertToEditData(result, files);

  onProgress?.(1.0, 'Upload complete!');

  return editData;
}

/**
 * Convert backend EditResult to frontend EditData format
 */
function convertToEditData(result: EditResult, files: File[]): EditData {
  const { sequencing, metadata } = result;

  // Create file URL map
  const fileUrlMap = new Map<string, string>();
  files.forEach(file => {
    fileUrlMap.set(file.name, URL.createObjectURL(file));
  });

  // Create segments from metadata
  const segments: Segment[] = [];
  metadata.clips.forEach((clip) => {
    clip.segments.forEach((seg, segIndex) => {
      const segmentId = `${clip.id}-segment-${segIndex}`;
      segments.push({
        id: segmentId,
        src: fileUrlMap.get(clip.file) || clip.file,
        sourceStart: seg.start / 1000,  // Convert ms to seconds
        sourceEnd: seg.end / 1000,
        duration: (seg.end - seg.start) / 1000,
        type: seg.type === 'A-ROLL' ? 'aroll' : 'broll',
      });
    });
  });

  // Create clips from timeline
  const clips: Clip[] = [];
  let timelineOffset = 0;

  sequencing.timeline.forEach((entry, entryIndex) => {
    const duration = (entry.end - entry.start) / 1000;

    // Find matching segment
    const matchingSegment = segments.find(seg => {
      const segStart = seg.sourceStart * 1000;
      const segEnd = seg.sourceEnd * 1000;
      return seg.src === (fileUrlMap.get(entry.file) || entry.file) &&
             entry.start >= segStart && entry.end <= segEnd;
    });

    if (matchingSegment) {
      clips.push({
        id: `clip-${entryIndex}`,
        segmentId: matchingSegment.id,
        src: matchingSegment.src,
        timelineStart: timelineOffset,
        timelineEnd: timelineOffset + duration,
        trimStart: (entry.start / 1000) - matchingSegment.sourceStart,
        trimEnd: (entry.end / 1000) - matchingSegment.sourceStart,
        transform: {
          scale: 1.0,
          position: { x: 0, y: 0 },
          rotation: 0,
        },
        opacity: 1.0,
      });

      timelineOffset += duration;
    }
  });

  // Create main layer with clips
  const mainLayer: Layer = {
    id: 'video-main',
    type: 'video',
    zIndex: 0,
    name: 'Main Video',
    clips,
  };

  // Calculate total duration
  const totalDuration = timelineOffset;

  return {
    version: '1.0',
    duration: totalDuration,
    fps: 30,
    resolution: { width: 540, height: 960 },
    layers: [mainLayer],
    segments,
    transcript: {
      text: sequencing.final_transcript,
      words: extractWordsFromMetadata(metadata),
    },
  };
}

/**
 * Extract word-level timestamps from metadata
 */
function extractWordsFromMetadata(metadata: EditResult['metadata']): Array<{ text: string; start: number; end: number }> {
  const words: Array<{ text: string; start: number; end: number }> = [];

  metadata.clips.forEach(clip => {
    clip.segments.forEach(segment => {
      if (segment.words) {
        segment.words.forEach(word => {
          words.push({
            text: word.w,
            start: word.s / 1000,  // Convert ms to seconds
            end: word.e / 1000,
          });
        });
      }
    });
  });

  return words;
}
