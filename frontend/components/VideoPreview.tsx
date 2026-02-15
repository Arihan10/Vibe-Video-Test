'use client';

import { useEffect, useLayoutEffect, useRef, useCallback, forwardRef, useImperativeHandle } from 'react';
import { usePlayer } from '@/contexts/PlayerContext';
import { useEditor } from '@/contexts/EditorContext';
import type { RenderSurface } from '@/lib/export';
import type { Segment, Effect, ColorGradeProperties, BlurProperties, CaptionProperties } from '@/lib/types';
import { WebGLVideoRenderer, type CaptionData } from '@/lib/webgl-renderer';
import { registerRenderSurface } from '@/lib/player-api';
import { AudioPlaybackManager } from '@/lib/audio-playback';

const VideoPreview = forwardRef<RenderSurface>((_props, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoPoolRef = useRef<Map<string, HTMLVideoElement>>(new Map()); // Keyed by segment ID
  const videoDurationsRef = useRef<Map<string, number>>(new Map()); // Track actual video durations
  const rendererRef = useRef<WebGLVideoRenderer | null>(null);
  const activeVideoRef = useRef<HTMLVideoElement | null>(null);
  const renderTimeRef = useRef<number>(0);
  const exportingRef = useRef<boolean>(false);
  const audioManagerRef = useRef<AudioPlaybackManager | null>(null);
  const thumbnailGenerationInProgressRef = useRef<Set<string>>(new Set()); // Track which segments are generating thumbnails
  const isPlayingRef = useRef(false);
  const playbackInfoRef = useRef<{
    clipStart: number;
    clipEnd: number;
    sourceStartPlusTrim: number;
  } | null>(null);

  const { currentTime, isPlaying, renderSurface, seek: playerSeek, seekVersion, reportPlaybackTime, pause, duration } = usePlayer();
  const { getActiveClip, getActiveEffects, getSegment, editData, updateSegment } = useEditor();

  // Keep ref in sync for use in RAF callbacks
  isPlayingRef.current = isPlaying;

  const width = 540;
  const height = 960;

  // Generate thumbnails for a video segment
  const generateThumbnails = useCallback(async (video: HTMLVideoElement, segment: Segment): Promise<string[]> => {
    const thumbnails: string[] = [];
    const thumbnailInterval = 1.0; // Generate thumbnail every 1 second
    const thumbnailWidth = 80;
    const thumbnailHeight = 142;

    const canvas = document.createElement('canvas');
    canvas.width = thumbnailWidth;
    canvas.height = thumbnailHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return thumbnails;

    // Capture thumbnails for the ENTIRE video at regular intervals (1 per second)
    const videoDuration = video.duration;
    console.log(`🎬 [${segment.id}] Generating ${Math.ceil(videoDuration)} thumbnails (${videoDuration.toFixed(2)}s)`);

    for (let time = 0; time < videoDuration; time += thumbnailInterval) {
      try {
        // Seek to the time (add small offset to avoid black frames at 0s)
        const seekTime = time === 0 ? 0.1 : time;
        const targetTime = Math.min(seekTime, videoDuration - 0.01);

        // Debug first iteration
        if (time === 0) {
          console.log(`🎬 [${segment.id}] First thumbnail: seeking from ${video.currentTime.toFixed(2)}s to ${targetTime.toFixed(2)}s`);
        }

        // Set current time and wait for seeked event
        video.currentTime = targetTime;

        await new Promise<void>((resolve) => {
          let resolved = false;
          const onSeeked = () => {
            if (resolved) return;
            resolved = true;
            video.removeEventListener('seeked', onSeeked);
            resolve();
          };
          video.addEventListener('seeked', onSeeked);
          // Timeout fallback
          setTimeout(() => {
            if (!resolved) {
              resolved = true;
              video.removeEventListener('seeked', onSeeked);
              resolve();
            }
          }, 300);
        });

        // Wait for frame to fully decode
        await new Promise(resolve => setTimeout(resolve, 100));

        // Verify we're at the right time (allow more tolerance: 1.5s for keyframe snapping)
        const actualTime = video.currentTime;
        const timeDiff = Math.abs(actualTime - seekTime);

        if (time === 0) {
          console.log(`🎬 [${segment.id}] First thumbnail: got ${actualTime.toFixed(2)}s, diff=${timeDiff.toFixed(2)}s`);
        }

        // More lenient check - allow up to 1.5s difference (for keyframe snapping)
        // Only break if we're clearly at the wrong time
        if (timeDiff > 1.5) {
          console.log(`🎬 [${segment.id}] Seek too far off at ${actualTime.toFixed(2)}s (wanted ${seekTime.toFixed(2)}s), stopping`);
          break;
        }

        // Clear canvas before drawing
        ctx.clearRect(0, 0, thumbnailWidth, thumbnailHeight);

        // Draw the frame
        ctx.drawImage(video, 0, 0, thumbnailWidth, thumbnailHeight);

        // Convert to data URL
        const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
        thumbnails.push(dataUrl);

        // Log progress every 10 thumbnails
        if (thumbnails.length % 10 === 0 || thumbnails.length === 1) {
          console.log(`🎬 [${segment.id}] Generated ${thumbnails.length} thumbnails...`);
        }
      } catch (error) {
        console.error(`🎬 [${segment.id}] Failed to generate thumbnail:`, error);
      }
    }

    console.log(`✅ [${segment.id}] Thumbnail generation complete: ${thumbnails.length} thumbnails`);
    return thumbnails;
  }, []);

  // Initialize WebGL renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    try {
      rendererRef.current = new WebGLVideoRenderer(canvas, width, height);
    } catch (error) {
      console.error('Failed to initialize WebGL renderer:', error);
    }

    return () => {
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  // Cleanup video pool on component unmount only
  useEffect(() => {
    return () => {
      videoPoolRef.current.forEach(video => {
        video.src = '';
        video.load();
      });
      videoPoolRef.current.clear();
      thumbnailGenerationInProgressRef.current.clear();
    };
  }, []);

  // Preload video pool (one video element per segment)
  useEffect(() => {
    const videoPool = videoPoolRef.current;
    const durationsMap = videoDurationsRef.current;
    const segments = editData.segments || [];

    // Create video elements for each segment
    segments.forEach(segment => {
      if (videoPool.has(segment.id)) return;

      // Create and configure video element
      const video = document.createElement('video');
      video.playsInline = true;
      video.muted = true;
      video.preload = 'auto';
      video.crossOrigin = 'anonymous';

      const videoSrc = segment.src.startsWith('blob:') || segment.src.startsWith('http')
        ? segment.src
        : window.location.origin + segment.src;

      video.src = videoSrc;

      // Capture video duration when loaded
      video.onloadedmetadata = () => {
        durationsMap.set(segment.id, video.duration);

        // Validate segment range
        if (segment.sourceEnd > video.duration) {
          console.warn(
            `⚠️  Segment ${segment.id} has invalid range: ` +
            `sourceEnd (${segment.sourceEnd}s) exceeds video duration (${video.duration.toFixed(2)}s). ` +
            `Missing portion will show as grey.`
          );
        }

        // Update duration immediately
        if (segment.duration !== video.duration) {
          updateSegment(segment.id, { duration: video.duration });
        }
      };

      // Wait for video to be fully buffered before generating thumbnails
      video.oncanplaythrough = async () => {
        const needsThumbnails = !segment.thumbnails || segment.thumbnails.length === 0;
        const alreadyGenerating = thumbnailGenerationInProgressRef.current.has(segment.id);

        // Remove the listener immediately (synchronously) to prevent duplicate calls
        video.oncanplaythrough = null;

        if (needsThumbnails && !alreadyGenerating) {
          // Mark as in progress
          thumbnailGenerationInProgressRef.current.add(segment.id);

          console.log(`📹 Video ${segment.id} fully loaded, generating thumbnails...`);
          try {
            const thumbnails = await generateThumbnails(video, segment);
            if (thumbnails.length > 0) {
              updateSegment(segment.id, { thumbnails });
            }
          } finally {
            // Remove from in-progress set when done
            thumbnailGenerationInProgressRef.current.delete(segment.id);
          }
        }
      };

      video.load();

      videoPool.set(segment.id, video);
    });

    // Remove old video elements for deleted segments
    const segmentIds = new Set(segments.map(s => s.id));
    Array.from(videoPool.keys()).forEach(segmentId => {
      if (!segmentIds.has(segmentId)) {
        const video = videoPool.get(segmentId);
        if (video) {
          video.src = '';
          video.load();
        }
        videoPool.delete(segmentId);
        thumbnailGenerationInProgressRef.current.delete(segmentId);
      }
    });

    // No cleanup needed - video elements persist in ref
    // They're only removed when segments are deleted (handled above)
  }, [editData.segments, generateThumbnails, updateSegment]);

  // Initialize audio playback manager
  useEffect(() => {
    // Clean up old manager if exists
    if (audioManagerRef.current) {
      audioManagerRef.current.dispose();
      audioManagerRef.current = null;
    }

    // Create new manager
    const manager = new AudioPlaybackManager(editData);
    audioManagerRef.current = manager;

    // Initialize asynchronously
    manager.initialize().catch(err => {
      console.error('Failed to initialize audio manager:', err);
    });

    return () => {
      if (audioManagerRef.current) {
        audioManagerRef.current.dispose();
        audioManagerRef.current = null;
      }
    };
  }, [editData]);

  // Sync audio on play/pause/seek state changes (not on every playback time update)
  useEffect(() => {
    if (!audioManagerRef.current) return;
    audioManagerRef.current.update(currentTime, isPlaying, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, seekVersion]);

  // Keep render time ref in sync with currentTime when paused (for scrubbing)
  // During playback, the render loop updates renderTimeRef from the video element
  useLayoutEffect(() => {
    if (!isPlaying) {
      renderTimeRef.current = currentTime;
    }
  }, [currentTime, isPlaying]);

  // Render a single frame with frame-accurate positioning
  const renderFrame = useCallback(async (): Promise<void> => {
    const renderer = rendererRef.current;
    if (!renderer) return;

    const time = renderTimeRef.current;
    const activeClip = getActiveClip(time);

    if (activeClip) {
      const segment = getSegment(activeClip.segmentId);
      if (!segment) return;

      const video = videoPoolRef.current.get(segment.id);
      if (!video) return;

      // Calculate segment source duration and clip trim values
      const segmentSourceDuration = segment.sourceEnd - segment.sourceStart;
      const clipTrimStart = activeClip.trimStart ?? 0;
      const clipTrimEnd = activeClip.trimEnd ?? segmentSourceDuration;
      const clipSourceDuration = clipTrimEnd - clipTrimStart;
      const clipTimelineDuration = activeClip.timelineEnd - activeClip.timelineStart;

      // Calculate progress through the clip (0 to 1)
      const clipProgress = (time - activeClip.timelineStart) / clipTimelineDuration;

      // Map to the trimmed source range
      const trimmedSourceOffset = clipProgress * clipSourceDuration;
      const expectedSourceTime = segment.sourceStart + clipTrimStart + trimmedSourceOffset;

      // Check if this source time is beyond the video's actual duration
      const videoDuration = videoDurationsRef.current.get(segment.id) || video.duration;
      if (expectedSourceTime >= videoDuration) {
        // Source time is invalid - show grey/empty
        renderer.clear();
        return;
      }

      // Check if video has data
      if (video.readyState < video.HAVE_CURRENT_DATA) return;

      // Verify video is at correct position (within 0.05s tolerance)
      // During playback, skip this for the actively-playing video (it advances
      // naturally), but still seek any other video (e.g. B-roll on another layer).
      // During export, skip this check entirely — seek() already positioned the
      // video as accurately as the browser allows. Bailing here would leave stale
      // content on the canvas, producing duplicate frames in the export.
      const timeDiff = Math.abs(video.currentTime - expectedSourceTime);
      if (!exportingRef.current && timeDiff > 0.05 && (!isPlaying || video !== activeVideoRef.current)) {
        video.currentTime = Math.min(expectedSourceTime, videoDuration - 0.01);
        return; // Don't render this frame, wait for seek to complete
      }

      // Get active effects and extract visual effect parameters
      const activeEffects = getActiveEffects(time);
      const effectParams = {
        brightness: 0,
        contrast: 0,
        saturation: 0,
        blur: 0,
      };

      const captionData: CaptionData[] = [];

      // Combine effects (additive for color grading)
      activeEffects.forEach((effect: Effect) => {
        if (effect.type === 'colorGrade') {
          const props = effect.properties as ColorGradeProperties;
          effectParams.brightness += props.brightness ?? 0;
          effectParams.contrast += props.contrast ?? 0;
          effectParams.saturation += props.saturation ?? 0;
        } else if (effect.type === 'blur') {
          const props = effect.properties as BlurProperties;
          effectParams.blur = Math.max(effectParams.blur, props.strength ?? 0);
        } else if (effect.type === 'caption') {
          const props = effect.properties as CaptionProperties;
          // const duration = effect.timelineEnd - effect.timelineStart; // Not currently used
          const relativeTime = time - effect.timelineStart;

          // Find current word index
          let currentWordIndex = -1;
          if (props.words) {
            for (let i = 0; i < props.words.length; i++) {
              if (relativeTime >= props.words[i].start && relativeTime < props.words[i].end) {
                currentWordIndex = i;
                break;
              }
            }
          }

          captionData.push({
            text: props.text,
            words: props.words,
            currentWordIndex,
            fontSize: props.fontSize,
            fontFamily: props.fontFamily,
            fontWeight: props.fontWeight,
            color: props.color,
            highlightColor: props.highlightColor,
            backgroundColor: props.backgroundColor,
            padding: props.padding,
            borderRadius: props.borderRadius,
            position: props.position,
            alignment: props.alignment,
            shadow: props.shadow,
          });
        }
      });

      // Render the current frame with effects
      renderer.render(video, activeClip.transform, activeClip.opacity ?? 1.0, effectParams);

      // Render captions on top
      renderer.renderCaptions(captionData);
    } else {
      renderer.clear();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying]);

  // Seek to a specific time
  const seek = useCallback(async (time: number): Promise<void> => {
    renderTimeRef.current = time;
    const activeClip = getActiveClip(time);
    if (!activeClip) return;

    const segment = getSegment(activeClip.segmentId);
    if (!segment) return;

    const video = videoPoolRef.current.get(segment.id);
    if (!video) return;

    // Calculate segment source duration and clip trim values
    const segmentSourceDuration = segment.sourceEnd - segment.sourceStart;
    const clipTrimStart = activeClip.trimStart ?? 0;
    const clipTrimEnd = activeClip.trimEnd ?? segmentSourceDuration;
    const clipSourceDuration = clipTrimEnd - clipTrimStart;
    const clipTimelineDuration = activeClip.timelineEnd - activeClip.timelineStart;

    // Calculate progress through the clip (0 to 1)
    const clipProgress = (time - activeClip.timelineStart) / clipTimelineDuration;

    // Map to the trimmed source range
    const trimmedSourceOffset = clipProgress * clipSourceDuration;
    const sourceTime = segment.sourceStart + clipTrimStart + trimmedSourceOffset;

    // Get actual video duration and clamp source time
    const videoDuration = videoDurationsRef.current.get(segment.id) || video.duration;
    const clampedSourceTime = Math.min(sourceTime, Math.max(0, videoDuration - 0.01));

    // During export, use a tight threshold for frame-accurate seeking.
    // The default 0.1s threshold skips seeks when frames are <100ms apart
    // (e.g. 33ms at 30fps), causing duplicate frames and ~10fps output.
    const seekThreshold = exportingRef.current ? 0.001 : 0.1;
    if (Math.abs(video.currentTime - clampedSourceTime) > seekThreshold) {
      video.currentTime = clampedSourceTime;
      await new Promise<void>((resolve) => {
        let resolved = false;
        const onSeeked = () => {
          if (resolved) return;
          resolved = true;
          video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        video.addEventListener('seeked', onSeeked);
        setTimeout(() => {
          if (!resolved) {
            resolved = true;
            video.removeEventListener('seeked', onSeeked);
            resolve();
          }
        }, 2000);
      });
    }

    // Seek audio as well
    if (audioManagerRef.current) {
      await audioManagerRef.current.seek(time);
    }

    await renderFrame();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renderFrame]);

  // Expose RenderSurface interface
  useImperativeHandle(ref, () => ({
    canvas: canvasRef.current!,
    width,
    height,
    seek,
    renderFrame,
    setExporting: (exporting: boolean) => { exportingRef.current = exporting; },
  }), [seek, renderFrame]);

  // Register with global API
  useEffect(() => {
    if (!canvasRef.current) return;

    const surface: RenderSurface = {
      canvas: canvasRef.current,
      width,
      height,
      seek,
      renderFrame,
      setExporting: (exporting: boolean) => { exportingRef.current = exporting; },
    };

    const surfaceRef = renderSurface;
    surfaceRef.current = surface;
    registerRenderSurface(surface);

    return () => {
      surfaceRef.current = null;
      registerRenderSurface(null);
    };
  }, [renderSurface, seek, renderFrame]);

  // Handle playback state: start/stop video based on isPlaying and seekVersion
  // During playback, the video element is the authoritative clock — no RAF-based
  // time advancement. This eliminates the dual-clock feedback loop that caused
  // stuttering and aggressive resyncing.
  useEffect(() => {
    if (!isPlaying) {
      // Paused - stop all videos
      videoPoolRef.current.forEach(v => { if (!v.paused) v.pause(); });
      activeVideoRef.current = null;
      playbackInfoRef.current = null;
      return;
    }

    // Playing - find active clip and start video playback
    const activeClip = getActiveClip(currentTime);

    if (!activeClip) {
      // No clip at current time - stop playback
      videoPoolRef.current.forEach(v => { if (!v.paused) v.pause(); });
      activeVideoRef.current = null;
      playbackInfoRef.current = null;
      pause();
      return;
    }

    const segment = getSegment(activeClip.segmentId);
    if (!segment) return;

    const video = videoPoolRef.current.get(segment.id);
    if (!video) return;

    // Calculate source time for this clip at current timeline position
    const trimStart = activeClip.trimStart ?? 0;
    const progressThroughClip = currentTime - activeClip.timelineStart;
    const sourceTime = segment.sourceStart + trimStart + progressThroughClip;
    const videoDuration = videoDurationsRef.current.get(segment.id) || video.duration;

    if (sourceTime >= videoDuration) {
      // Beyond video duration - cannot play
      return;
    }

    // Pause all other videos
    videoPoolRef.current.forEach(v => { if (v !== video && !v.paused) v.pause(); });

    // Seek video to correct position and play
    const clampedSourceTime = Math.min(sourceTime, videoDuration - 0.01);
    video.currentTime = clampedSourceTime;
    video.play().catch(() => {});
    activeVideoRef.current = video;

    // Store clip info for the render loop (video time -> timeline time conversion)
    const clipStart = activeClip.timelineStart;
    const clipEnd = activeClip.timelineEnd;
    const sourceStartPlusTrim = segment.sourceStart + trimStart;

    playbackInfoRef.current = {
      clipStart,
      clipEnd,
      sourceStartPlusTrim,
    };

    // Capture segment id for duration lookups in handler
    const segmentId = segment.id;

    // timeupdate handler: push time to UI and detect clip boundaries
    const handleTimeUpdate = () => {
      if (activeVideoRef.current !== video) return;

      const videoTime = video.currentTime;
      const timelineTime = clipStart + (videoTime - sourceStartPlusTrim);

      // Check if video reached end of file
      const dur = videoDurationsRef.current.get(segmentId) || video.duration;
      if (videoTime >= dur - 0.1) {
        video.pause();
        if (clipEnd < duration) {
          playerSeek(clipEnd);
        } else {
          pause();
        }
        return;
      }

      // Check clip boundary
      if (timelineTime >= clipEnd) {
        video.pause();
        if (clipEnd < duration) {
          playerSeek(clipEnd);
        } else {
          pause();
        }
        return;
      }

      // Update UI time (does NOT trigger this effect to re-run)
      reportPlaybackTime(timelineTime);
    };

    // Handle video element reaching natural end
    const handleEnded = () => {
      if (activeVideoRef.current !== video) return;
      if (clipEnd < duration) {
        playerSeek(clipEnd);
      } else {
        pause();
      }
    };

    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('ended', handleEnded);

    return () => {
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('ended', handleEnded);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, seekVersion]);

  // Continuous rendering loop
  useEffect(() => {
    let frameId: number;
    let audioSyncCounter = 0;

    const animate = () => {
      if (!exportingRef.current) {
        // During playback, derive render time from the video element (60fps accuracy)
        // This is the single source of truth for rendering while playing
        if (isPlayingRef.current && activeVideoRef.current && !activeVideoRef.current.paused && playbackInfoRef.current) {
          const info = playbackInfoRef.current;
          const videoTime = activeVideoRef.current.currentTime;
          const timelineTime = info.clipStart + (videoTime - info.sourceStartPlusTrim);
          // Only accept if within valid clip range — guards against stale video
          // position while an async seek is still in progress
          if (timelineTime >= info.clipStart && timelineTime < info.clipEnd) {
            renderTimeRef.current = timelineTime;
          }
        }

        renderFrame();

        // Throttled audio gain/fade updates during playback (~12 updates/sec)
        if (isPlayingRef.current && audioManagerRef.current) {
          audioSyncCounter++;
          if (audioSyncCounter % 5 === 0) {
            audioManagerRef.current.update(renderTimeRef.current, true, null);
          }
        }
      }
      frameId = requestAnimationFrame(animate);
    };

    frameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frameId);
    };
  }, [renderFrame]);

  return (
    <div className="relative w-full h-full flex items-center justify-center bg-[#0a0a0a] rounded-lg overflow-hidden">
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        className="max-w-full max-h-full rounded"
        style={{ aspectRatio: '9/16' }}
      />
    </div>
  );
});

VideoPreview.displayName = 'VideoPreview';

export default VideoPreview;
