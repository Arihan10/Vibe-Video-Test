import type { FFmpeg } from "@ffmpeg/ffmpeg";
import type { EditData, Clip, Layer } from "@/lib/types";

/**
 * Audio Processing for Video Export
 *
 * Handles extraction and mixing of audio from A-roll clips during export.
 * Audio is embedded in source .mp4 files and processed according to clip properties.
 */

export interface AudioSegment {
  sourcePath: string;
  sourceStart: number; // Start time in source video
  sourceEnd: number; // End time in source video
  timelineStart: number; // Start time in output timeline
  timelineEnd: number; // End time in output timeline
  muted: boolean;
  gain: number;
  fadeIn: number;
  fadeOut: number;
}

/**
 * Extract audio segments from edit data
 * Only processes A-roll clips (main video layer) with audio enabled
 */
export function extractAudioSegments(editData: EditData): AudioSegment[] {
  const segments: AudioSegment[] = [];

  // Find the A-roll layer (typically zIndex 0, named "video-main" or similar)
  // For now, we'll process the first layer as A-roll
  const aRollLayer = editData.layers.find(
    (layer) => layer.zIndex === 0 || layer.id.includes("main")
  );

  if (!aRollLayer || !aRollLayer.clips) {
    return segments;
  }

  // Process each clip in the A-roll layer
  for (const clip of aRollLayer.clips) {
    // Get source path (prefer segment reference, fall back to legacy)
    const segment = editData.segments?.find((s) => s.id === clip.segmentId);
    const sourcePath = segment?.src ?? clip.src;

    if (!sourcePath) {
      console.warn(`Clip ${clip.id} has no source path, skipping audio`);
      continue;
    }

    // Calculate source times
    const sourceStart = clip.trimStart ?? (segment?.sourceStart ?? clip.sourceStart ?? 0);
    const sourceEnd = clip.trimEnd ?? (segment?.sourceEnd ?? clip.sourceEnd ?? 0);

    // Get audio properties (default to unmuted, full gain, no fades)
    const audio = clip.audio ?? {
      muted: false,
      gain: 1.0,
      fadeIn: 0,
      fadeOut: 0,
    };

    // Skip if audio is muted
    if (audio.muted) {
      continue;
    }

    segments.push({
      sourcePath,
      sourceStart,
      sourceEnd,
      timelineStart: clip.timelineStart,
      timelineEnd: clip.timelineEnd,
      muted: audio.muted,
      gain: audio.gain,
      fadeIn: audio.fadeIn,
      fadeOut: audio.fadeOut,
    });
  }

  return segments;
}

/**
 * Process audio tracks using FFmpeg
 *
 * This function:
 * 1. Extracts audio from each source video
 * 2. Applies gain, fades, and timing adjustments
 * 3. Composites all audio segments into a single track
 * 4. Returns the path to the final audio file in FFmpeg's filesystem
 *
 * @param ffmpeg FFmpeg instance
 * @param audioSegments Array of audio segments to process
 * @param duration Total duration of the output video
 * @returns Path to the final audio file, or null if no audio
 */
export async function processAudioTracks(
  ffmpeg: FFmpeg,
  audioSegments: AudioSegment[],
  duration: number
): Promise<string | null> {
  if (audioSegments.length === 0) {
    return null;
  }

  // Fetch audio source files into FFmpeg's virtual filesystem.
  // FFmpeg WASM can only read from its in-memory FS, not from URLs.
  const sourceToFsPath = new Map<string, string>();
  const fetchedFiles: string[] = [];

  for (let i = 0; i < audioSegments.length; i++) {
    const seg = audioSegments[i];
    if (sourceToFsPath.has(seg.sourcePath)) continue;

    const fsName = `audio_src_${i}.mp4`;
    console.log(`[Audio] Fetching source ${i}: ${seg.sourcePath}`);
    const response = await fetch(seg.sourcePath);
    const data = new Uint8Array(await response.arrayBuffer());
    await ffmpeg.writeFile(fsName, data);
    sourceToFsPath.set(seg.sourcePath, fsName);
    fetchedFiles.push(fsName);
  }

  // Build a filter complex that:
  // 1. Extracts and trims each audio segment
  // 2. Applies volume and fade filters
  // 3. Delays to position on timeline
  // 4. Mixes all segments together

  const filterParts: string[] = [];
  const inputFiles: string[] = [];

  // Process each segment
  for (let i = 0; i < audioSegments.length; i++) {
    const seg = audioSegments[i];
    const inputLabel = `[${i}:a]`;
    const outputLabel = `[a${i}]`;

    // Build filter chain for this segment:
    // 1. atrim: Extract the time range from source
    // 2. asetpts: Reset timestamps
    // 3. volume: Apply gain
    // 4. afade: Apply fade in/out
    // 5. adelay: Position on timeline

    let filter = `${inputLabel}`;

    // Trim to source range
    filter += `atrim=start=${seg.sourceStart}:end=${seg.sourceEnd},asetpts=N/SR/TB`;

    // Apply volume/gain
    if (seg.gain !== 1.0) {
      filter += `,volume=${seg.gain}`;
    }

    // Apply fade in
    if (seg.fadeIn > 0) {
      filter += `,afade=t=in:st=0:d=${seg.fadeIn}`;
    }

    // Apply fade out
    if (seg.fadeOut > 0) {
      const segmentDuration = seg.sourceEnd - seg.sourceStart;
      const fadeOutStart = segmentDuration - seg.fadeOut;
      filter += `,afade=t=out:st=${fadeOutStart}:d=${seg.fadeOut}`;
    }

    // Delay to timeline position (in milliseconds)
    const delayMs = Math.floor(seg.timelineStart * 1000);
    if (delayMs > 0) {
      filter += `,adelay=${delayMs}|${delayMs}`;
    }

    filter += outputLabel;
    filterParts.push(filter);
    inputFiles.push(sourceToFsPath.get(seg.sourcePath)!);
  }

  // Mix all audio segments
  const mixInputs = audioSegments.map((_, i) => `[a${i}]`).join("");
  const mixFilter = `${mixInputs}amix=inputs=${audioSegments.length}:duration=longest:dropout_transition=0[aout]`;
  filterParts.push(mixFilter);

  const filterComplex = filterParts.join(";");

  // Build FFmpeg command
  const args: string[] = [];

  // Add input files
  for (const inputFile of inputFiles) {
    args.push("-i", inputFile);
  }

  // Add filter complex
  args.push("-filter_complex", filterComplex);

  // Map output audio
  args.push("-map", "[aout]");

  // Audio codec settings
  args.push("-c:a", "aac", "-b:a", "192k");

  // Output file
  const outputAudioFile = "audio_mix.aac";
  args.push("-y", outputAudioFile);

  console.log('[Audio] Processing audio with', audioSegments.length, 'segments');
  console.log('[Audio] FFmpeg command:', args.join(' '));

  // Execute FFmpeg
  try {
    await ffmpeg.exec(args);
    console.log('[Audio] Audio processing complete:', outputAudioFile);
  } catch (error) {
    console.error('[Audio] Audio processing failed:', error);
    throw error;
  } finally {
    // Clean up fetched source files from FFmpeg FS
    for (const file of fetchedFiles) {
      try { await ffmpeg.deleteFile(file); } catch {}
    }
  }

  return outputAudioFile;
}

/**
 * Combine video frames with audio track
 *
 * @param ffmpeg FFmpeg instance
 * @param videoFile Path to video file (without audio)
 * @param audioFile Path to audio file
 * @param outputFile Path for final output
 */
export async function combineVideoAndAudio(
  ffmpeg: FFmpeg,
  videoFile: string,
  audioFile: string,
  outputFile: string
): Promise<void> {
  console.log('[Audio] Combining video and audio:', { videoFile, audioFile, outputFile });

  try {
    await ffmpeg.exec([
      "-i", videoFile,
      "-i", audioFile,
      "-c:v", "copy",
      "-c:a", "aac",
      "-strict", "experimental",
      "-y",
      outputFile,
    ]);
    console.log('[Audio] Video and audio combined successfully');

    // Verify the output file was created
    try {
      const files = await ffmpeg.listDir('/');
      const outputExists = files.some(f => f.name === outputFile);
      console.log('[Audio] Output file exists:', outputExists);
      if (!outputExists) {
        console.error('[Audio] Available files:', files.map(f => f.name).join(', '));
      }
    } catch (e) {
      console.warn('[Audio] Could not verify output file:', e);
    }
  } catch (error) {
    console.error('[Audio] Failed to combine video and audio:', error);
    throw error;
  }
}
