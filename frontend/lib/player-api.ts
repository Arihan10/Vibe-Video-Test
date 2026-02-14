/**
 * Global Player API
 *
 * Access the video player's seek and renderFrame functions globally.
 * This is useful for:
 * - Clicking on transcript words to jump to specific times
 * - Exporting videos frame-by-frame using ffmpeg
 * - Programmatically controlling video playback
 *
 * Usage:
 * ```typescript
 * import { getPlayerAPI } from '@/lib/player-api';
 *
 * // Seek to 5 seconds
 * const api = getPlayerAPI();
 * if (api) {
 *   await api.seek(5);
 * }
 *
 * // Render a single frame (useful for export)
 * if (api) {
 *   await api.renderFrame();
 * }
 *
 * // Get the canvas for exporting
 * if (api) {
 *   const canvas = api.canvas;
 *   const dataURL = canvas.toDataURL('image/png');
 * }
 * ```
 */

import type { RenderSurface } from '@/lib/export';
import { exportVideo as exportVideoInternal } from '@/lib/export';
import type { EditData } from '@/lib/types';

let globalRenderSurface: RenderSurface | null = null;

/**
 * Register the render surface (called by VideoPreview)
 * @internal
 */
export function registerRenderSurface(surface: RenderSurface | null): void {
  globalRenderSurface = surface;
}

/**
 * Get the player API for global access
 * Returns null if the video player is not yet initialized
 */
export function getPlayerAPI(): RenderSurface | null {
  return globalRenderSurface;
}

/**
 * Export frame-by-frame to a callback function
 * Useful for ffmpeg integration
 *
 * @param startTime - Start time in seconds
 * @param endTime - End time in seconds
 * @param fps - Frames per second (default: 30)
 * @param onFrame - Callback function that receives canvas data URL for each frame
 *
 * @example
 * ```typescript
 * import { exportFrames } from '@/lib/player-api';
 *
 * await exportFrames(0, 10, 30, async (frameDataURL, time, frameNumber) => {
 *   console.log(`Frame ${frameNumber} at time ${time}s`);
 *   // Send to ffmpeg or save to file
 *   await fetch('/api/export-frame', {
 *     method: 'POST',
 *     body: JSON.stringify({ frame: frameDataURL, time, frameNumber })
 *   });
 * });
 * ```
 */
export async function exportFrames(
  startTime: number,
  endTime: number,
  fps: number = 30,
  onFrame: (frameDataURL: string, time: number, frameNumber: number) => Promise<void>
): Promise<void> {
  const api = getPlayerAPI();
  if (!api) {
    throw new Error('Player API not available. Make sure the video player is initialized.');
  }

  const frameDuration = 1 / fps;
  let currentTime = startTime;
  let frameNumber = 0;
 
  while (currentTime <= endTime) {
    // Seek to the frame time
    await api.seek(currentTime);

    // Render the frame
    await api.renderFrame();

    // Get the frame as data URL
    const frameDataURL = api.canvas.toDataURL('image/png');

    // Call the callback
    await onFrame(frameDataURL, currentTime, frameNumber);

    // Move to next frame
    currentTime += frameDuration;
    frameNumber++;
  }
}

/**
 * Export a single frame at a specific time
 *
 * @param time - Time in seconds
 * @param format - Image format (default: 'image/png')
 * @returns Data URL of the frame
 *
 * @example
 * ```typescript
 * import { exportFrame } from '@/lib/player-api';
 *
 * const frameDataURL = await exportFrame(5.5);
 * // Use the data URL to display or download the frame
 * ```
 */
export async function exportFrame(time: number, format: string = 'image/png'): Promise<string> {
  const api = getPlayerAPI();
  if (!api) {
    throw new Error('Player API not available. Make sure the video player is initialized.');
  }

  // Seek to the time
  await api.seek(time);

  // Render the frame
  await api.renderFrame();

  // Return the frame as data URL
  return api.canvas.toDataURL(format);
}

/**
 * Export the current video as MP4 using FFmpeg WASM
 *
 * @param fps - Frames per second for the output video (default: 30)
 * @param duration - Duration of the video in seconds
 * @param editData - Optional edit data for audio processing
 * @param onProgress - Optional callback for progress updates (0-1)
 * @param signal - Optional AbortSignal for cancellation
 * @returns Promise that resolves to the video Blob
 *
 * @example
 * ```typescript
 * import { exportVideo } from '@/lib/player-api';
 *
 * // Export a 10-second video at 30fps with audio
 * const videoBlob = await exportVideo(30, 10, editData, (progress) => {
 *   console.log(`Export progress: ${Math.round(progress * 100)}%`);
 * });
 *
 * // Download the video
 * const url = URL.createObjectURL(videoBlob);
 * const a = document.createElement('a');
 * a.href = url;
 * a.download = 'video.mp4';
 * a.click();
 * URL.revokeObjectURL(url);
 * ```
 */
export async function exportVideo(
  fps: number = 30,
  duration: number,
  editData?: EditData,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal
): Promise<Blob> {
  const api = getPlayerAPI();
  if (!api) {
    throw new Error('Player API not available. Make sure the video player is initialized.');
  }

  return exportVideoInternal(api, fps, duration, editData, onProgress, signal);
}
