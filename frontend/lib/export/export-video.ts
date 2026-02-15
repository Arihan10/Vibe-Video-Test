import { FFmpeg } from "@ffmpeg/ffmpeg";
import { initFFmpeg } from "./ffmpeg-helper";
import { captureFrame } from "./frame-capture";
import type { RenderSurface } from "./render-surface";
import type { EditData } from "@/lib/types";
import {
  extractAudioSegments,
  processAudioTracks,
  combineVideoAndAudio,
} from "./audio-processor";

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
 * and encodes them into an MP4 video using FFmpeg. If editData is provided,
 * also processes and mixes audio from A-roll clips.
 *
 * @param surface The render surface to export from
 * @param fps Frames per second for the output video
 * @param duration Duration of the video in seconds
 * @param editData Optional edit data for audio processing
 * @param onProgress Optional callback for progress updates (0-1)
 * @param signal Optional AbortSignal for cancellation
 * @returns Promise that resolves to the video Blob
 * @throws Error if export fails or is aborted
 */
export async function exportVideo(
  surface: RenderSurface,
  fps: number,
  duration: number,
  editData?: EditData,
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

  // Pause the interactive animation loop so it doesn't race with export
  surface.setExporting?.(true);

  // Calculate total frames
  const totalFrames = Math.ceil(duration * fps);
  const frameInterval = 1 / fps;

  // Frame file naming pattern
  const framePattern = "frame_%d.jpg";
  const videoOnlyFile = "video_only.mp4";
  const outputFileName = "output.mp4";

  // Track frame files for cleanup
  const frameFiles: string[] = [];
  let audioFile: string | null = null;

  try {
    console.log('[Export] Step 1: Capturing frames', { totalFrames, duration, fps });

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

      // Log first few frames
      if (frameIndex < 3) {
        console.log(`[Export] Wrote frame ${frameFileName}, size: ${frameData.length} bytes`);
      }

      // Update progress (0-1 range, frames take 80% of progress)
      const progress = ((frameIndex + 1) / totalFrames) * 0.8;
      onProgress?.(progress);
    }

    console.log(`[Export] Step 1 complete: ${frameFiles.length} frames captured`);

    // Verify frames were written successfully
    if (frameFiles.length === 0) {
      throw new Error('No frames were captured');
    }

    // Check for abort before encoding
    if (signal?.aborted) {
      throw new Error("Export was aborted");
    }

    console.log('[Export] Step 2: Encoding video from frames');
    console.log('[Export] Frame files:', frameFiles.slice(0, 5).join(', '), '...');
    console.log('[Export] FFmpeg command:', [
      "-framerate", fps.toString(),
      "-start_number", "1",
      "-i", framePattern,
      "-c:v", "libx264",
      "-preset", "ultrafast",
      "-pix_fmt", "yuv420p",
      "-crf", "18",
      "-y",
      videoOnlyFile,
    ].join(' '));

    // Step 2: Encode MP4 from frames (video only, no audio yet)
    // Using libx264 with ultrafast preset — the default "medium" preset is
    // prohibitively slow in WASM. Preset controls speed vs compression-efficiency,
    // not visual quality (CRF still determines that). The file will be larger
    // but encoding is dramatically faster.
    try {
      await ffmpeg.exec([
        "-framerate",
        fps.toString(),
        "-start_number",
        "1", // Frames start at 1, not 0
        "-i",
        framePattern,
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-pix_fmt",
        "yuv420p",
        "-crf",
        "18",
        "-y", // Overwrite output file if it exists
        videoOnlyFile,
      ]);
      console.log('[Export] Step 2 complete: video encoded');
    } catch (error) {
      console.error('[Export] FFmpeg encoding failed:', error);
      throw error;
    }

    onProgress?.(0.85);

    // Check for abort after encoding
    if (signal?.aborted) {
      throw new Error("Export was aborted");
    }

    // Step 3: Process audio if editData is provided
    let finalOutputFile = videoOnlyFile;

    console.log('[Export] Step 3: Processing audio');
    if (editData) {
      const audioSegments = extractAudioSegments(editData);
      console.log('[Export] Found', audioSegments.length, 'audio segments');

      if (audioSegments.length > 0) {
        // Process audio tracks
        audioFile = await processAudioTracks(ffmpeg, audioSegments, duration);
        console.log('[Export] Audio file created:', audioFile);

        if (audioFile) {
          // Combine video and audio
          console.log('[Export] Combining video and audio...');
          await combineVideoAndAudio(
            ffmpeg,
            videoOnlyFile,
            audioFile,
            outputFileName
          );
          finalOutputFile = outputFileName;
          console.log('[Export] Final output file set to:', finalOutputFile);
        }
      } else {
        console.log('[Export] No audio segments, using video-only file');
      }
    } else {
      console.log('[Export] No editData provided, using video-only file');
    }

    onProgress?.(0.95);

    // Check for abort before reading output
    if (signal?.aborted) {
      throw new Error("Export was aborted");
    }

    console.log('[Export] Step 4: Reading output file:', finalOutputFile);

    // Debug: List all files in FFmpeg filesystem
    try {
      const files = await ffmpeg.listDir('/');
      console.log('[Export] Files in FFmpeg FS:', files.map(f => f.name).join(', '));
    } catch (e) {
      console.warn('[Export] Could not list FFmpeg FS:', e);
    }

    // Step 4: Read the output file
    let outputData;
    try {
      outputData = await ffmpeg.readFile(finalOutputFile);
      console.log('[Export] Step 4 complete: output file read, size:',
        outputData instanceof Uint8Array ? outputData.length : 'unknown');
    } catch (error) {
      console.error('[Export] Failed to read output file:', finalOutputFile, error);

      // Try to get more info about what files exist
      try {
        const allFiles = await ffmpeg.listDir('/');
        console.error('[Export] Available files:', allFiles.map(f => `${f.name} (${f.isDir ? 'dir' : 'file'})`).join(', '));
      } catch (listError) {
        console.error('[Export] Could not list files:', listError);
      }

      throw new Error(`Failed to read output file '${finalOutputFile}': ${error}`);
    }

    // Step 5: Cleanup - remove all temporary files from FFmpeg FS
    const filesToCleanup = [
      ...frameFiles,
      videoOnlyFile,
      outputFileName,
    ];
    if (audioFile) {
      filesToCleanup.push(audioFile);
    }
    await cleanupFiles(ffmpeg, filesToCleanup);

    onProgress?.(1.0);

    // Convert to Blob
    // readFile returns FileData (Uint8Array | string), for binary files it's Uint8Array
    const data = outputData instanceof Uint8Array
      ? new Uint8Array(outputData)
      : new TextEncoder().encode(outputData);
    return new Blob([data], { type: "video/mp4" });
  } catch (error) {
    console.error('[Export] Error during export:', error);
    console.error('[Export] Error stack:', error instanceof Error ? error.stack : 'no stack');

    // Cleanup on error
    try {
      const allFiles = [...frameFiles, videoOnlyFile, outputFileName];
      if (audioFile) {
        allFiles.push(audioFile);
      }
      console.log('[Export] Cleaning up', allFiles.length, 'files after error');
      await cleanupFiles(ffmpeg, allFiles);
    } catch (cleanupError) {
      // Ignore cleanup errors, but log them
      console.warn("[Export] Failed to cleanup files after error:", cleanupError);
    }

    // Re-throw with context if it's not already an Error
    if (error instanceof Error) {
      console.error('[Export] Throwing error:', error.message);
      throw error;
    }
    const errorMsg = `Export failed: ${String(error)}`;
    console.error('[Export] Throwing error:', errorMsg);
    throw new Error(errorMsg);
  } finally {
    // Resume the interactive animation loop
    surface.setExporting?.(false);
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

