import { FFmpeg } from "@ffmpeg/ffmpeg";
import { toBlobURL } from "@ffmpeg/util";

/**
 * FFmpeg WASM Helper for Video Export
 * 
 * Provides a singleton FFmpeg instance that is initialized once
 * and reused across multiple export operations.
 * 
 * This module is framework-agnostic and only handles FFmpeg initialization.
 */

let ffmpegInstance: FFmpeg | null = null;
let initializationPromise: Promise<FFmpeg> | null = null;

/**
 * Initialize and return a singleton FFmpeg instance
 * 
 * The instance is cached and reused across multiple calls.
 * If already initialized, returns the existing instance immediately.
 * 
 * @returns Promise that resolves to the FFmpeg instance
 * @throws Error if FFmpeg fails to load
 */
export async function initFFmpeg(): Promise<FFmpeg> {
  // Return existing instance if already initialized
  if (ffmpegInstance) {
    return ffmpegInstance;
  }

  // If initialization is in progress, wait for it
  if (initializationPromise) {
    return initializationPromise;
  }

  // Start initialization
  initializationPromise = (async () => {
    try {
      const ffmpeg = new FFmpeg();

      // Load FFmpeg core from npm package via CDN
      // Using unpkg.com to serve @ffmpeg/core package files
      const baseURL = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm";

      await ffmpeg.load({
        coreURL: await toBlobURL(
          `${baseURL}/ffmpeg-core.js`,
          "text/javascript"
        ),
        wasmURL: await toBlobURL(
          `${baseURL}/ffmpeg-core.wasm`,
          "application/wasm"
        ),
      });

      ffmpegInstance = ffmpeg;
      return ffmpeg;
    } catch (error) {
      // Reset promise on error so retry is possible
      initializationPromise = null;
      throw new Error(
        `Failed to initialize FFmpeg: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  })();

  return initializationPromise;
}

/**
 * Get the current FFmpeg instance if initialized
 * 
 * @returns FFmpeg instance or null if not initialized
 */
export function getFFmpegInstance(): FFmpeg | null {
  return ffmpegInstance;
}


