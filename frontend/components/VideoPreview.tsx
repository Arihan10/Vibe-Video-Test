'use client';

import { useEffect, useRef, useCallback, forwardRef, useImperativeHandle } from 'react';
import { usePlayer } from '@/contexts/PlayerContext';
import { useEditor } from '@/contexts/EditorContext';
import type { RenderSurface } from '@/lib/export';
import { WebGLVideoRenderer } from '@/lib/webgl-renderer';
import { registerRenderSurface } from '@/lib/player-api';

const VideoPreview = forwardRef<RenderSurface>((_props, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoPoolRef = useRef<Map<string, HTMLVideoElement>>(new Map()); // Keyed by segment ID
  const rendererRef = useRef<WebGLVideoRenderer | null>(null);
  const activeVideoRef = useRef<HTMLVideoElement | null>(null);
  const lastTimeRef = useRef<number>(0);

  const { currentTime, isPlaying, play, pause, renderSurface, setCurrentTime } = usePlayer();
  const { getActiveClip, getSegment, editData } = useEditor();

  const width = 540;
  const height = 960;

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

  // Preload video pool (one video element per segment)
  useEffect(() => {
    const videoPool = videoPoolRef.current;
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
      }
    });

    return () => {
      videoPool.forEach(video => {
        video.src = '';
        video.load();
      });
      videoPool.clear();
    };
  }, [editData.segments]);

  // Render a single frame with frame-accurate positioning
  const renderFrame = useCallback(async (): Promise<void> => {
    const renderer = rendererRef.current;
    if (!renderer) return;

    const activeClip = getActiveClip(currentTime);

    if (activeClip) {
      const segment = getSegment(activeClip.segmentId);
      if (!segment) return;

      const video = videoPoolRef.current.get(segment.id);
      if (!video || video.readyState < video.HAVE_CURRENT_DATA) return;

      // Calculate the exact source time this clip should be at
      const expectedSourceTime = segment.sourceStart + (currentTime - activeClip.timelineStart);

      // Verify video is at correct position (within 0.05s tolerance)
      const timeDiff = Math.abs(video.currentTime - expectedSourceTime);
      if (timeDiff > 0.05 && !isPlaying) {
        // If paused and video is not at correct position, seek it
        video.currentTime = expectedSourceTime;
        return; // Don't render this frame, wait for seek to complete
      }

      // Render the current frame
      renderer.render(video, activeClip.transform, activeClip.opacity ?? 1.0);
    } else {
      renderer.clear();
    }
  }, [currentTime, isPlaying, getActiveClip, getSegment]);

  // Seek to a specific time
  const seek = useCallback(async (time: number): Promise<void> => {
    const activeClip = getActiveClip(time);
    if (!activeClip) return;

    const segment = getSegment(activeClip.segmentId);
    if (!segment) return;

    const video = videoPoolRef.current.get(segment.id);
    if (!video) return;

    const sourceTime = segment.sourceStart + (time - activeClip.timelineStart);

    if (Math.abs(video.currentTime - sourceTime) > 0.1) {
      video.currentTime = sourceTime;
      await new Promise<void>((resolve) => {
        const onSeeked = () => {
          video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        video.addEventListener('seeked', onSeeked);
      });
    }

    await renderFrame();
  }, [getActiveClip, getSegment, renderFrame]);

  // Expose RenderSurface interface
  useImperativeHandle(ref, () => ({
    canvas: canvasRef.current!,
    width,
    height,
    seek,
    renderFrame,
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
    };

    const surfaceRef = renderSurface;
    surfaceRef.current = surface;
    registerRenderSurface(surface);

    return () => {
      surfaceRef.current = null;
      registerRenderSurface(null);
    };
  }, [renderSurface, seek, renderFrame]);

  // Handle playback state and time synchronization
  useEffect(() => {
    const activeClip = getActiveClip(currentTime);

    if (!activeClip) {
      // No active clip - pause all videos
      videoPoolRef.current.forEach(v => v.pause());
      activeVideoRef.current = null;
      return;
    }

    const segment = getSegment(activeClip.segmentId);
    if (!segment) return;

    const video = videoPoolRef.current.get(segment.id);
    if (!video) return;

    // Calculate exact source time for this clip at current timeline position
    const sourceTime = segment.sourceStart + (currentTime - activeClip.timelineStart);

    // Check if video element changed (switching between segments)
    const videoChanged = activeVideoRef.current !== video;
    const needsSeek = videoChanged ||
                      (!isPlaying && Math.abs(currentTime - lastTimeRef.current) > 0.5) ||
                      Math.abs(video.currentTime - sourceTime) > 0.1;

    if (needsSeek) {
      // Force video to exact position
      console.log(`🎯 Seeking ${activeClip.id} (segment: ${segment.id}) to source time: ${sourceTime.toFixed(2)}s`);
      video.currentTime = sourceTime;
      lastTimeRef.current = currentTime;
    }

    // Update active video reference
    if (videoChanged) {
      // Pause the old video before switching
      if (activeVideoRef.current && !activeVideoRef.current.paused) {
        activeVideoRef.current.pause();
      }
      console.log(`🔄 Switching to clip: ${activeClip.id}, segment: ${segment.id}`);
      activeVideoRef.current = video;
    }

    // Handle play/pause
    if (isPlaying) {
      // Ensure all other videos are paused
      videoPoolRef.current.forEach(v => {
        if (v !== video && !v.paused) v.pause();
      });

      // Play current video
      if (video.paused) {
        video.play().catch(() => {});
      }

      // Set up timeupdate listener with captured segment/clip references
      const clipId = activeClip.id;
      const segmentId = segment.id;
      const clipStart = activeClip.timelineStart;
      const clipEnd = activeClip.timelineEnd;
      const segmentStart = segment.sourceStart;

      const handleTimeUpdate = () => {
        // Only process if this is still the active video
        if (activeVideoRef.current !== video) {
          console.log(`⚠️  timeupdate from inactive video (segment: ${segmentId})`);
          return;
        }

        const videoTime = video.currentTime;
        const timelineTime = clipStart + (videoTime - segmentStart);

        // Debug logging (throttled)
        if (Math.random() < 0.1) {
          console.log(`⏱️  ${clipId} (segment: ${segmentId}): video=${videoTime.toFixed(2)}s → timeline=${timelineTime.toFixed(2)}s`);
        }

        // Verify we're still in the correct clip
        if (timelineTime >= clipStart && timelineTime <= clipEnd) {
          lastTimeRef.current = timelineTime;
          setCurrentTime(timelineTime);
        } else {
          // Clip boundary reached
          console.log(`⏹️  Clip ${clipId} ended at timeline ${timelineTime.toFixed(2)}s`);
          video.pause();
        }
      };

      video.addEventListener('timeupdate', handleTimeUpdate);

      return () => {
        video.removeEventListener('timeupdate', handleTimeUpdate);
      };
    } else {
      // Paused - ensure all videos are stopped
      videoPoolRef.current.forEach(v => {
        if (!v.paused) v.pause();
      });
    }
  }, [currentTime, isPlaying, getActiveClip, getSegment, setCurrentTime]);

  // Continuous rendering loop
  useEffect(() => {
    let frameId: number;

    const animate = () => {
      renderFrame();
      frameId = requestAnimationFrame(animate);
    };

    frameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frameId);
    };
  }, [renderFrame]);

  const handlePlayToggle = () => {
    if (isPlaying) {
      pause();
    } else {
      play();
    }
  };

  return (
    <div className="relative flex items-center justify-center bg-[#0a0a0a] rounded-lg overflow-hidden" style={{ aspectRatio: '9/16' }}>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        className="max-w-full max-h-full rounded"
      />

      {/* Play/Pause overlay */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <button
          onClick={handlePlayToggle}
          className="pointer-events-auto w-16 h-16 rounded-full bg-blue-500/80 hover:bg-blue-500 transition-colors flex items-center justify-center"
        >
          {isPlaying ? (
            <svg className="w-8 h-8 text-white" fill="currentColor" viewBox="0 0 24 24">
              <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
            </svg>
          ) : (
            <svg className="w-8 h-8 text-white ml-1" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>

        <div className="absolute top-4 left-4 text-white text-sm font-medium pointer-events-none">
          Video Preview
        </div>
      </div>
    </div>
  );
});

VideoPreview.displayName = 'VideoPreview';

export default VideoPreview;
