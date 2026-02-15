/**
 * Video Upload API
 *
 * Handles uploading videos to the backend /api/edit endpoint
 * and converting the response to the frontend editor format.
 */

import type { EditData, Layer, Clip, Segment } from '@/lib/types';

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

export interface FileUploadProgress {
  fileName: string;
  progress: number;
  status: 'pending' | 'uploading' | 'processing' | 'complete' | 'error';
  message: string;
}

/**
 * Simulate progressive upload with fake incremental updates
 */
function createFakeProgressUpdater(
  onProgress: (progress: number, message: string) => void,
  startProgress: number,
  endProgress: number,
  duration: number,
  message: string
): () => void {
  const interval = 100; // Update every 100ms
  const steps = duration / interval;
  const increment = (endProgress - startProgress) / steps;
  let currentProgress = startProgress;
  let stepCount = 0;

  const timer = setInterval(() => {
    stepCount++;
    currentProgress += increment;

    if (currentProgress >= endProgress || stepCount >= steps) {
      currentProgress = endProgress;
      clearInterval(timer);
    }

    onProgress(currentProgress, message);
  }, interval);

  return () => clearInterval(timer);
}

/**
 * Upload videos to backend for editing
 */
export async function uploadVideosForEditing(
  files: File[],
  onProgress?: (progress: number, message: string) => void,
  onFileProgress?: (fileProgress: FileUploadProgress[]) => void
): Promise<EditData> {
  if (files.length === 0) {
    throw new Error('No files provided');
  }

  // Initialize file progress tracking
  const fileProgress: FileUploadProgress[] = files.map(file => ({
    fileName: file.name,
    progress: 0,
    status: 'pending',
    message: 'Waiting to upload...',
  }));

  const updateFileProgress = (index: number, updates: Partial<FileUploadProgress>) => {
    fileProgress[index] = { ...fileProgress[index], ...updates };
    onFileProgress?.([...fileProgress]);
  };

  onProgress?.(0, 'Preparing upload...');

  // Update all files to uploading status
  fileProgress.forEach((_, index) => {
    updateFileProgress(index, {
      status: 'uploading',
      progress: 0.05,
      message: 'Uploading to server...',
    });
  });

  // Create FormData with all files
  const formData = new FormData();
  files.forEach(file => {
    formData.append('files', file);
  });

  // Start fake progress for upload phase (10% -> 35% over 3 seconds)
  const stopUploadProgress = onProgress
    ? createFakeProgressUpdater(onProgress, 0.1, 0.35, 3000, `Uploading ${files.length} video${files.length > 1 ? 's' : ''}...`)
    : () => {};

  // Simulate file-by-file upload progress
  let fileProgressInterval: NodeJS.Timeout | undefined;
  if (onFileProgress) {
    let fileProgressValue = 0.1;
    fileProgressInterval = setInterval(() => {
      fileProgressValue = Math.min(0.4, fileProgressValue + 0.02);
      fileProgress.forEach((_, index) => {
        if (fileProgress[index].status === 'uploading') {
          updateFileProgress(index, {
            progress: fileProgressValue,
          });
        }
      });
    }, 200);
  }

  onProgress?.(0.1, `Uploading ${files.length} video${files.length > 1 ? 's' : ''}...`);

  // Upload to backend
  let response: Response;
  try {
    response = await fetch(`http://localhost:8000/api/edit`, {
      method: 'POST',
      body: formData,
    });
  } catch (error) {
    stopUploadProgress();
    if (fileProgressInterval) clearInterval(fileProgressInterval);
    throw error;
  }

  stopUploadProgress();
  if (fileProgressInterval) clearInterval(fileProgressInterval);

  if (!response.ok) {
    const error = await response.text();
    // Mark all as error
    fileProgress.forEach((_, index) => {
      updateFileProgress(index, {
        status: 'error',
        message: 'Upload failed',
      });
    });
    throw new Error(`Upload failed: ${error}`);
  }

  // Update all files to processing status
  fileProgress.forEach((_, index) => {
    updateFileProgress(index, {
      status: 'processing',
      progress: 0.45,
      message: 'Processing on server...',
    });
  });

  // Start fake progress for processing phase (45% -> 75% over 5 seconds)
  const stopProcessingProgress = onProgress
    ? createFakeProgressUpdater(onProgress, 0.45, 0.75, 5000, 'Processing videos on server...')
    : () => {};

  // Simulate file-by-file processing progress
  let processingProgressInterval: NodeJS.Timeout | undefined;
  if (onFileProgress) {
    let procProgressValue = 0.45;
    processingProgressInterval = setInterval(() => {
      procProgressValue = Math.min(0.75, procProgressValue + 0.03);
      fileProgress.forEach((_, index) => {
        if (fileProgress[index].status === 'processing') {
          updateFileProgress(index, {
            progress: procProgressValue,
          });
        }
      });
    }, 250);
  }

  onProgress?.(0.45, 'Processing videos on server...');

  let result: any;
  try {
    result = await response.json();
    console.log('[Upload] Backend response received');
    console.log('[Upload] Response keys:', Object.keys(result));
    console.log('[Upload] Full response:', JSON.stringify(result, null, 2));
  } catch (error) {
    stopProcessingProgress();
    if (processingProgressInterval) clearInterval(processingProgressInterval);
    console.error('[Upload] Failed to parse backend response:', error);
    throw error;
  }

  stopProcessingProgress();
  if (processingProgressInterval) clearInterval(processingProgressInterval);

  // Update all files to converting status
  fileProgress.forEach((_, index) => {
    updateFileProgress(index, {
      progress: 0.8,
      message: 'Converting format...',
    });
  });

  onProgress?.(0.8, 'Converting to editor format...');

  // Convert backend format to frontend EditData
  console.log('[Upload] Converting backend response to EditData...');
  const editData = convertBackendResponseToEditData(result, files);
  console.log('[Upload] Conversion complete:', editData);

  // Mark all as complete with smooth final progress
  fileProgress.forEach((_, index) => {
    updateFileProgress(index, {
      progress: 0.95,
      message: 'Finalizing...',
    });
  });

  onProgress?.(0.95, 'Finalizing...');

  // Small delay before completion
  await new Promise(resolve => setTimeout(resolve, 300));

  // Mark all as complete
  fileProgress.forEach((_, index) => {
    updateFileProgress(index, {
      status: 'complete',
      progress: 1.0,
      message: 'Complete!',
    });
  });

  onProgress?.(1.0, 'Upload complete!');

  return editData;
}

/**
 * Convert backend response to frontend EditData format
 * Handles timeline with A-roll, B-roll overlays, and word-level transcripts
 */
function convertBackendResponseToEditData(backendResponse: any, files: File[]): EditData {
  console.log('[Convert] Starting conversion with files:', files.map(f => f.name));

  // Create file URL map
  const fileUrlMap = new Map<string, string>();
  files.forEach(file => {
    const blobUrl = URL.createObjectURL(file);
    fileUrlMap.set(file.name, blobUrl);
    console.log('[Convert] Created blob URL for', file.name, ':', blobUrl);
  });

  // Extract data from backend response
  const timeline = backendResponse?.sequencing?.timeline || [];
  const metadata = backendResponse?.metadata?.results || [];

  console.log('[Convert] Timeline entries:', timeline.length);
  console.log('[Convert] Metadata results:', metadata.length);

  if (timeline.length === 0) {
    console.warn('[Convert] No timeline entries found, creating empty data');
    return {
      duration: 0,
      layers: [{
        id: 'video-main',
        type: 'video',
        zIndex: 0,
        name: 'Main Video',
        clips: [],
      }],
      segments: [],
    };
  }

  // Build word lookup map from metadata
  const wordsByFile = new Map<string, any[]>();
  metadata.forEach((result: any) => {
    const clipId = result.clip_id;
    const words = result.result?.transcription?.words || [];
    if (words.length > 0) {
      wordsByFile.set(clipId, words);
      console.log(`[Convert] Found ${words.length} words for ${clipId}`);
    }
  });

  // Create main timeline clips and segments
  const mainClips: Clip[] = [];
  const mainSegments: Segment[] = [];
  const brollClips: Clip[] = [];
  const brollSegments: Segment[] = [];
  let timelineOffset = 0;

  timeline.forEach((entry: any, index: number) => {
    const fileName = entry.file;
    const blobUrl = fileUrlMap.get(fileName);
    if (!blobUrl) {
      console.warn(`[Convert] No blob URL for ${fileName}, skipping`);
      return;
    }

    const startMs = entry.start || 0;
    const endMs = entry.end || 0;
    const durationSec = (endMs - startMs) / 1000;
    const transcript = entry.transcript || '';

    console.log(`[Convert] Entry ${index}:`, { fileName, startMs, endMs, durationSec, transcript });

    // Get words for this segment
    const fileWords = wordsByFile.get(fileName) || [];
    const segmentWords = fileWords
      .filter((w: any) => w.start >= startMs && w.end <= endMs)
      .map((w: any) => ({
        text: w.text,
        start: timelineOffset + (w.start - startMs) / 1000, // Timeline position
        end: timelineOffset + (w.end - startMs) / 1000,
        sourceStart: w.start / 1000, // Source video position
        sourceEnd: w.end / 1000,
        speaker: w.speaker,
      }));

    // Create main segment
    const segmentId = `segment-${index}`;
    mainSegments.push({
      id: segmentId,
      src: blobUrl,
      sourceStart: startMs / 1000,
      sourceEnd: endMs / 1000,
      duration: durationSec,
      text: transcript,
      words: segmentWords,
      timelineStart: timelineOffset,
      timelineEnd: timelineOffset + durationSec,
      clipId: `clip-${index}`,
    });

    // Create main clip
    mainClips.push({
      id: `clip-${index}`,
      segmentId: segmentId,
      src: blobUrl,
      timelineStart: timelineOffset,
      timelineEnd: timelineOffset + durationSec,
      trimStart: 0,
      trimEnd: durationSec,
      transform: { x: 0, y: 0, scale: 1.0, rotation: 0 },
      opacity: 1.0,
      layer: 'main',
      zIndex: 0,
    });

    // Handle B-roll overlay if present
    if (entry.overlay) {
      const overlayFile = entry.overlay.file;
      const overlayBlobUrl = fileUrlMap.get(overlayFile);
      if (overlayBlobUrl) {
        const overlayStartMs = entry.overlay.start || 0;
        const overlayEndMs = entry.overlay.end || 0;
        const overlayDurationSec = (overlayEndMs - overlayStartMs) / 1000;
        const overlayAtMs = entry.overlay.at || 0;
        const overlayTimelineStart = timelineOffset + (overlayAtMs - startMs) / 1000;

        console.log(`[Convert] B-roll overlay for entry ${index}:`, {
          overlayFile,
          overlayStartMs,
          overlayEndMs,
          overlayAtMs,
          mainClipStart: startMs,
          mainClipTimelineStart: timelineOffset,
          overlayTimelineStart,
          overlayDurationSec,
          overlayBlobUrl,
        });

        const brollSegmentId = `broll-segment-${index}`;
        brollSegments.push({
          id: brollSegmentId,
          src: overlayBlobUrl,
          sourceStart: overlayStartMs / 1000,
          sourceEnd: overlayEndMs / 1000,
          duration: overlayDurationSec,
          timelineStart: overlayTimelineStart,
          timelineEnd: overlayTimelineStart + overlayDurationSec,
          clipId: `broll-clip-${index}`,
        });

        brollClips.push({
          id: `broll-clip-${index}`,
          segmentId: brollSegmentId,
          src: overlayBlobUrl,
          timelineStart: overlayTimelineStart,
          timelineEnd: overlayTimelineStart + overlayDurationSec,
          trimStart: 0,
          trimEnd: overlayDurationSec,
          transform: { x: 0, y: 0, scale: 1.0, rotation: 0 },
          opacity: 1.0,
          layer: 'broll',
          zIndex: 1,
        });

        console.log(`[Convert] Created B-roll clip:`, {
          id: `broll-clip-${index}`,
          timelineStart: overlayTimelineStart,
          timelineEnd: overlayTimelineStart + overlayDurationSec,
          sourceStart: overlayStartMs / 1000,
          sourceEnd: overlayEndMs / 1000,
        });
      } else {
        console.warn(`[Convert] No blob URL found for B-roll file: ${overlayFile}`);
      }
    }

    timelineOffset += durationSec;
  });

  // Create layers
  const layers: Layer[] = [
    {
      id: 'video-main',
      type: 'video',
      zIndex: 0,
      name: 'Main Video',
      clips: mainClips,
    },
  ];

  if (brollClips.length > 0) {
    layers.push({
      id: 'video-broll',
      type: 'video',
      zIndex: 1,
      name: 'B-Roll',
      clips: brollClips,
    });
  }

  const result: EditData = {
    duration: timelineOffset,
    layers,
    segments: [...mainSegments, ...brollSegments],
  };

  console.log('[Convert] Conversion complete:', {
    duration: result.duration,
    mainClips: mainClips.length,
    brollClips: brollClips.length,
    totalSegments: result.segments?.length,
    totalWords: mainSegments.reduce((sum, seg) => sum + (seg.words?.length || 0), 0),
  });

  return result;
}
