import { FFmpeg } from "@ffmpeg/ffmpeg";
import { initFFmpeg } from "./ffmpeg-helper";
import { captureFrame } from "./frame-capture";
import type { RenderSurface } from "./render-surface";

/**
 * Video Export Module
 * 
 * Exports frames from a RenderSurface into an MP4 video file
 * using FFmpeg WASM.
 */

/**
 * Export a video from a render surface
 * 
 * Iterates through frames at the specified FPS, captures each frame,
 * and encodes them into an MP4 video using FFmpeg.
 * 
 * @param surface The render surface to export from
 * @param fps Frames per second for the output video
 * @param duration Duration of the video in seconds
 * @param onProgress Optional callback for progress updates (0-1)
 * @param signal Optional AbortSignal for cancellation
 * @returns Promise that resolves to the video Blob
 * @throws Error if export fails or is aborted
 */
export async function exportVideo(
  surface: RenderSurface,
  fps: number,
  duration: number,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal
): Promise<Blob> {
  // Validate inputs
  if (fps <= 0) {
    throw new Error("FPS must be greater than 0");
  }
  if (duration <= 0) {
    throw new Error("Duration must be greater than 0");
  }
  if (!surface.canvas) {
    throw new Error("RenderSurface must have a valid canvas");
  }

  // Check for abort before starting
  if (signal?.aborted) {
    throw new Error("Export was aborted");
  }

  // Initialize FFmpeg
  const ffmpeg = await initFFmpeg();

  // Calculate total frames
  const totalFrames = Math.ceil(duration * fps);
  const frameInterval = 1 / fps;

  // Frame file naming pattern
  const framePattern = "frame_%d.jpg";
  const outputFileName = "output.mp4";

  // Track frame files for cleanup
  const frameFiles: string[] = [];

  try {
    // Step 1: Capture all frames

    for (let frameIndex = 0; frameIndex < totalFrames; frameIndex++) {
      // Check for abort at each iteration
      if (signal?.aborted) {
        throw new Error("Export was aborted");
      }

      // Calculate current time
      const currentTime = frameIndex * frameInterval;

      // Seek to the correct time
      await surface.seek(currentTime);

      // Render the frame
      await surface.renderFrame();

      // Capture the frame from canvas
      const frameData = await captureFrame(surface.canvas);

      // Write frame to FFmpeg filesystem
      // FFmpeg expects frames to be numbered starting from 1 for %d pattern
      const frameFileName = `frame_${frameIndex + 1}.jpg`;
      await ffmpeg.writeFile(frameFileName, frameData);
      frameFiles.push(frameFileName);

      // Update progress (0-1 range)
      const progress = (frameIndex + 1) / totalFrames;
      onProgress?.(progress);
    }

    // Check for abort before encoding
    if (signal?.aborted) {
      throw new Error("Export was aborted");
    }

    // Step 2: Encode MP4 from frames
    // Using libx264 codec with yuv420p pixel format and CRF 18 for good quality
    await ffmpeg.exec([
      "-framerate",
      fps.toString(),
      "-i",
      framePattern,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "18",
      "-y", // Overwrite output file if it exists
      outputFileName,
    ]);

    // Check for abort after encoding
    if (signal?.aborted) {
      throw new Error("Export was aborted");
    }

    // Step 3: Read the output file
    const outputData = await ffmpeg.readFile(outputFileName);

    // Step 4: Cleanup - remove frame files and output file from FFmpeg FS
    await cleanupFiles(ffmpeg, [...frameFiles, outputFileName]);

    // Convert to Blob
    // readFile returns FileData (Uint8Array | string), for binary files it's Uint8Array
    const data = outputData instanceof Uint8Array 
      ? outputData 
      : new TextEncoder().encode(outputData);
    return new Blob([data], { type: "video/mp4" });
  } catch (error) {
    // Cleanup on error
    try {
      const allFiles = frameFiles.length > 0 
        ? [...frameFiles, outputFileName]
        : [outputFileName];
      await cleanupFiles(ffmpeg, allFiles);
    } catch (cleanupError) {
      // Ignore cleanup errors, but log them
      console.warn("Failed to cleanup files after error:", cleanupError);
    }

    // Re-throw with context if it's not already an Error
    if (error instanceof Error) {
      throw error;
    }
    throw new Error(`Export failed: ${String(error)}`);
  }
}

/**
 * Clean up files from FFmpeg filesystem
 * 
 * @param ffmpeg FFmpeg instance
 * @param filenames Array of filenames to delete
 */
async function cleanupFiles(
  ffmpeg: FFmpeg,
  filenames: string[]
): Promise<void> {
  for (const filename of filenames) {
    try {
      await ffmpeg.deleteFile(filename);
    } catch {
      // File might not exist, ignore errors
      // This is expected for files that weren't created
    }
  }
}

