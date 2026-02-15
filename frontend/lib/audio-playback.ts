/**
 * Audio Playback Manager
 *
 * Manages audio playback for A-roll clips during preview/editing.
 * Handles gain control, muting, and synchronization with video timeline.
 */

import type { Clip, EditData } from './types';

export class AudioPlaybackManager {
  private audioElements: Map<string, HTMLAudioElement> = new Map();
  private audioContexts: Map<string, {
    context: AudioContext;
    source: MediaElementAudioSourceNode;
    gainNode: GainNode;
  }> = new Map();
  private activeAudioId: string | null = null;
  private editData: EditData;

  constructor(editData: EditData) {
    this.editData = editData;
  }

  /**
   * Initialize audio elements for all A-roll segments
   */
  async initialize(): Promise<void> {
    const aRollLayer = this.editData.layers.find(
      (layer) => layer.zIndex === 0 || layer.id.includes('main')
    );

    if (!aRollLayer || !aRollLayer.clips) return;

    // Get unique segment sources from A-roll clips
    const segmentSources = new Map<string, string>();

    for (const clip of aRollLayer.clips) {
      const segment = this.editData.segments?.find(s => s.id === clip.segmentId);
      const src = segment?.src ?? clip.src;

      if (src && !segmentSources.has(clip.segmentId)) {
        segmentSources.set(clip.segmentId, src);
      }
    }

    // Create audio elements for each segment
    for (const [segmentId, src] of segmentSources) {
      await this.createAudioElement(segmentId, src);
    }
  }

  /**
   * Create an audio element with Web Audio API for gain control
   */
  private async createAudioElement(segmentId: string, src: string): Promise<void> {
    // Create audio element
    const audio = new Audio();
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';

    const audioSrc = src.startsWith('blob:') || src.startsWith('http')
      ? src
      : window.location.origin + src;

    audio.src = audioSrc;

    // Create Web Audio context for gain control
    const audioContext = new AudioContext();
    const source = audioContext.createMediaElementSource(audio);
    const gainNode = audioContext.createGain();

    // Connect: source → gain → destination
    source.connect(gainNode);
    gainNode.connect(audioContext.destination);

    // Store references
    this.audioElements.set(segmentId, audio);
    this.audioContexts.set(segmentId, { context: audioContext, source, gainNode });

    // Load audio
    await new Promise<void>((resolve) => {
      audio.addEventListener('loadeddata', () => resolve(), { once: true });
      audio.load();
    });
  }

  /**
   * Update audio playback based on current timeline state
   * Audio always comes from A-roll layer, regardless of which clip is visually active
   */
  update(currentTime: number, isPlaying: boolean, _activeClip: Clip | null): void {
    // Find A-roll layer (typically zIndex 0 or id contains 'main')
    const aRollLayer = this.editData.layers.find(
      layer => layer.zIndex === 0 || layer.id.includes('main') || layer.id.includes('video-main')
    );

    if (!aRollLayer || !aRollLayer.clips) {
      this.stopAll();
      return;
    }

    // Find the A-roll clip at current timeline position
    const aRollClip = aRollLayer.clips.find(
      clip => currentTime >= clip.timelineStart && currentTime < clip.timelineEnd
    );

    if (!aRollClip) {
      this.stopAll();
      return;
    }

    const segment = this.editData.segments?.find(s => s.id === aRollClip.segmentId);
    if (!segment) return;

    const audio = this.audioElements.get(segment.id);
    const audioCtx = this.audioContexts.get(segment.id);

    if (!audio || !audioCtx) return;

    // Calculate source time
    const clipProgress = (currentTime - aRollClip.timelineStart) /
                        (aRollClip.timelineEnd - aRollClip.timelineStart);
    const trimStart = aRollClip.trimStart ?? 0;
    const trimEnd = aRollClip.trimEnd ?? (segment.sourceEnd - segment.sourceStart);
    const trimmedDuration = trimEnd - trimStart;
    const sourceTime = segment.sourceStart + trimStart + (clipProgress * trimmedDuration);

    // Debug logging
    if (Math.random() < 0.05) { // Log 5% of the time to avoid spam
      console.log('🔊 Audio Playback Debug:', {
        segmentId: segment.id,
        segmentSourceStart: segment.sourceStart,
        segmentSourceEnd: segment.sourceEnd,
        timelineTime: currentTime.toFixed(2),
        clipProgress: clipProgress.toFixed(2),
        calculatedSourceTime: sourceTime.toFixed(2),
        audioCurrentTime: audio.currentTime.toFixed(2),
        audioDuration: audio.duration.toFixed(2),
      });
    }

    // Handle clip switching
    if (this.activeAudioId !== segment.id) {
      this.stopAll();
      this.activeAudioId = segment.id;

      console.log('🔊 Switching audio to segment:', {
        segmentId: segment.id,
        sourceStart: segment.sourceStart,
        sourceEnd: segment.sourceEnd,
        seekingTo: sourceTime.toFixed(2),
      });

      // Seek to correct position
      if (Math.abs(audio.currentTime - sourceTime) > 0.1) {
        audio.currentTime = sourceTime;
      }
    }

    // Apply audio properties
    const audioProps = aRollClip.audio ?? {
      muted: false,
      gain: 1.0,
      fadeIn: 0,
      fadeOut: 0,
    };

    // Set muted state
    audio.muted = audioProps.muted;

    // Calculate gain with fade in/out
    let effectiveGain = audioProps.gain;

    const clipDuration = aRollClip.timelineEnd - aRollClip.timelineStart;
    const timeInClip = currentTime - aRollClip.timelineStart;

    // Apply fade in
    if (audioProps.fadeIn > 0 && timeInClip < audioProps.fadeIn) {
      const fadeMultiplier = timeInClip / audioProps.fadeIn;
      effectiveGain *= fadeMultiplier;
    }

    // Apply fade out
    if (audioProps.fadeOut > 0 && timeInClip > clipDuration - audioProps.fadeOut) {
      const timeUntilEnd = clipDuration - timeInClip;
      const fadeMultiplier = timeUntilEnd / audioProps.fadeOut;
      effectiveGain *= Math.max(0, fadeMultiplier);
    }

    // Set gain
    audioCtx.gainNode.gain.value = effectiveGain;

    // Resume audio context if suspended (browser autoplay policy)
    if (audioCtx.context.state === 'suspended') {
      audioCtx.context.resume();
    }

    // Handle playback
    if (isPlaying) {
      // Sync check - if audio is more than 0.1s off, resync
      if (Math.abs(audio.currentTime - sourceTime) > 0.1) {
        audio.currentTime = sourceTime;
      }

      if (audio.paused) {
        audio.play().catch(err => {
          console.warn('Audio playback failed:', err);
        });
      }
    } else {
      if (!audio.paused) {
        audio.pause();
      }
    }
  }

  /**
   * Stop all audio playback
   */
  private stopAll(): void {
    this.audioElements.forEach(audio => {
      if (!audio.paused) {
        audio.pause();
      }
    });
    this.activeAudioId = null;
  }

  /**
   * Seek audio to a specific timeline time
   * Always seeks A-roll audio, regardless of visual layer
   */
  async seek(time: number): Promise<void> {
    // Find A-roll layer
    const aRollLayer = this.editData.layers.find(
      layer => layer.zIndex === 0 || layer.id.includes('main') || layer.id.includes('video-main')
    );

    if (!aRollLayer || !aRollLayer.clips) return;

    // Find the A-roll clip at this timeline position
    const aRollClip = aRollLayer.clips.find(
      clip => time >= clip.timelineStart && time < clip.timelineEnd
    );

    if (!aRollClip) return;

    const segment = this.editData.segments?.find(s => s.id === aRollClip.segmentId);
    if (!segment) return;

    const audio = this.audioElements.get(segment.id);
    if (!audio) return;

    // Calculate source time
    const clipProgress = (time - aRollClip.timelineStart) /
                        (aRollClip.timelineEnd - aRollClip.timelineStart);
    const trimStart = aRollClip.trimStart ?? 0;
    const trimEnd = aRollClip.trimEnd ?? (segment.sourceEnd - segment.sourceStart);
    const trimmedDuration = trimEnd - trimStart;
    const sourceTime = segment.sourceStart + trimStart + (clipProgress * trimmedDuration);

    audio.currentTime = sourceTime;

    // Wait for seek to complete
    await new Promise<void>((resolve) => {
      const onSeeked = () => {
        audio.removeEventListener('seeked', onSeeked);
        resolve();
      };
      audio.addEventListener('seeked', onSeeked);
      setTimeout(() => resolve(), 100); // Timeout fallback
    });
  }

  /**
   * Cleanup resources
   */
  dispose(): void {
    this.stopAll();

    // Close audio contexts
    this.audioContexts.forEach(({ context }) => {
      context.close();
    });

    // Clear audio elements
    this.audioElements.forEach(audio => {
      audio.src = '';
      audio.load();
    });

    this.audioElements.clear();
    this.audioContexts.clear();
  }
}
