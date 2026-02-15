/**
 * Timeline State Manager
 * 
 * Stores and manages the timeline state for AI interactions.
 * Provides utilities to:
 * - Store the original backend response metadata
 * - Reconstruct a BackendResponse from current editor state
 * - Get the current state for AI requests
 */

import type { BackendResponse } from './data-loader';
import { getFilenameFromUrl } from './file-mapping';

// Store for the original metadata (transcription data per video file)
let storedMetadata: BackendResponse['metadata'] | null = null;

// Store for the original sequencing (for reference)
let originalSequencing: BackendResponse['sequencing'] | null = null;

/**
 * Store the original backend response for later reconstruction
 */
export function storeOriginalResponse(response: BackendResponse): void {
  storedMetadata = response.metadata;
  originalSequencing = response.sequencing;
  console.log('📦 Stored original backend response:', {
    totalClips: storedMetadata?.total_clips,
    results: storedMetadata?.results?.length,
  });
}

/**
 * Get the stored metadata
 */
export function getStoredMetadata(): BackendResponse['metadata'] | null {
  return storedMetadata;
}

/**
 * Convert source video URL to clip_id format used by backend
 * Uses reverse lookup for blob URLs
 */
function getClipIdFromSrc(src: string): string {
  // Handle blob URLs - use reverse lookup to get original filename
  if (src.startsWith('blob:')) {
    const filename = getFilenameFromUrl(src);
    if (filename) {
      // Return the filename (which is the clip_id used by backend)
      return filename;
    }
    console.warn('⚠️ Could not find filename for blob URL:', src.substring(0, 50));
    return src;
  }
  
  // Handle public/ paths (e.g., "/videos/clip_0.mp4")
  if (src.startsWith('/')) {
    const parts = src.split('/');
    const filename = parts[parts.length - 1];
    return filename;
  }
  
  // Extract filename from path
  const parts = src.split('/');
  const filename = parts[parts.length - 1];
  
  return filename;
}

/**
 * Reconstruct a BackendResponse from current editor state
 */
export function reconstructBackendResponse(
  segments: Array<{
    id: string;
    text: string;
    words: Array<{
      text: string;
      start: number;
      end: number;
      sourceStart: number;
      sourceEnd: number;
      speaker?: string;
    }>;
    startTime: number;
    endTime: number;
    sourceVideo: string;
    sourceStart: number;
    sourceEnd: number;
    clipId: string;
    parentSegmentId?: string;
    offsetFromParent?: number;
  }>,
  clips: Array<{
    id: string;
    segmentId?: string;
    src: string;
    sourceStart: number;
    sourceEnd: number;
    timelineStart: number;
    timelineEnd: number;
    layer?: string;
    zIndex?: number;
    parentSegmentId?: string;
  }>
): BackendResponse {
  // Separate main segments from b-roll
  const mainSegments = segments.filter(s => !s.parentSegmentId);
  const brollSegments = segments.filter(s => s.parentSegmentId);
  
  // Build timeline entries from main segments
  const timeline: BackendResponse['sequencing']['timeline'] = mainSegments.map(segment => {
    // Find associated b-roll
    const broll = brollSegments.find(b => b.parentSegmentId === segment.id);
    const brollClip = broll ? clips.find(c => c.segmentId === broll.id) : null;
    
    // Extract clip_id from source video path
    const clipId = getClipIdFromSrc(segment.sourceVideo);
    
    const entry: BackendResponse['sequencing']['timeline'][0] = {
      file: clipId,
      transcript: segment.text,
      start: Math.round(segment.sourceStart * 1000), // Convert to ms
      end: Math.round(segment.sourceEnd * 1000),
      effects: null,
      overlay: null,
    };
    
    // Add overlay if b-roll exists
    if (broll && brollClip) {
      const brollClipId = getClipIdFromSrc(broll.sourceVideo);
      
      // Calculate "at" time - when the overlay should appear (in source video time)
      const atTime = segment.sourceStart + (broll.offsetFromParent || 0);
      
      entry.overlay = {
        file: brollClipId,
        start: Math.round(broll.sourceStart * 1000),
        end: Math.round(broll.sourceEnd * 1000),
        at: Math.round(atTime * 1000),
      };
    }
    
    return entry;
  });
  
  // Build final transcript from all main segments
  const finalTranscript = mainSegments.map(s => s.text).join(' ');
  
  // Use stored metadata if available, otherwise create minimal metadata
  const metadata: BackendResponse['metadata'] = storedMetadata || {
    total_clips: 0,
    successful: 0,
    failed: 0,
    results: [],
  };
  
  return {
    sequencing: {
      final_transcript: finalTranscript,
      timeline,
    },
    metadata,
  };
}

/**
 * Check if we have stored metadata available
 */
export function hasStoredMetadata(): boolean {
  return storedMetadata !== null;
}

/**
 * Clear stored state (for testing or reset)
 */
export function clearStoredState(): void {
  storedMetadata = null;
  originalSequencing = null;
}
