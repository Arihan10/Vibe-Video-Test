'use client';

import { useEffect, useRef, useCallback, forwardRef, useImperativeHandle } from 'react';
import { usePlayer } from '@/contexts/PlayerContext';
import { useEditor } from '@/contexts/EditorContext';
import type { RenderSurface } from '@/lib/export';
import { WebGLVideoRenderer } from '@/lib/webgl-renderer';
import { registerRenderSurface } from '@/lib/player-api';

const VideoPreview = forwardRef<RenderSurface>((_props, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoPoolRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const rendererRef = useRef<WebGLVideoRenderer | null>(null);
  const renderFrameAnimationRef = useRef<number | null>(null);
  const activeClipRef = useRef<ReturnType<typeof getActiveClip>>(null);
  const lastSyncTimeRef = useRef<number>(0);

  const { currentTime, isPlaying, play, pause, renderSurface, setCurrentTime } = usePlayer();
  const { getActiveClip, editData } = useEditor();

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
      if (rendererRef.current) {
        rendererRef.current.dispose();
        rendererRef.current = null;
      }
    };
  }, [width, height]);

  // Preload all unique video sources
  useEffect(() => {
    const uniqueSources = new Set<string>();

    // Collect all unique video sources from editData
    editData.layers.forEach(layer => {
      layer.clips.forEach(clip => {
        if (clip.src && clip.src !== '/placeholder-video.mp4') {
          uniqueSources.add(clip.src);
        }
      });
    });

    // Create video elements for each unique source
    uniqueSources.forEach(src => {
      if (!videoPoolRef.current.has(src)) {
        const video = document.createElement('video');
        video.playsInline = true;
        video.muted = true;
        video.preload = 'auto';
        video.crossOrigin = 'anonymous';

        // Set source
        const videoSrc = src.startsWith('blob:') || src.startsWith('http')
          ? src
          : window.location.origin + src;

        video.src = videoSrc;
        video.load();

        // Add error handler
        video.onerror = () => {
          console.error('Video failed to load:', src, video.error);
        };

        // Log when video is ready
        video.onloadeddata = () => {
          console.log('Video preloaded:', src);
        };

        videoPoolRef.current.set(src, video);
      }
    });

    // Cleanup removed sources
    const currentSources = Array.from(videoPoolRef.current.keys());
    currentSources.forEach(src => {
      if (!uniqueSources.has(src)) {
        const video = videoPoolRef.current.get(src);
        if (video) {
          video.src = '';
          video.load();
        }
        videoPoolRef.current.delete(src);
      }
    });

    // Cleanup on unmount
    return () => {
      videoPoolRef.current.forEach(video => {
        video.src = '';
        video.load();
      });
      videoPoolRef.current.clear();
    };
  }, [editData]);

  // Get the video element for the active clip
  const getVideoForClip = useCallback((clip: ReturnType<typeof getActiveClip>) => {
    if (!clip) return null;
    return videoPoolRef.current.get(clip.src) || null;
  }, []);

  // Render a single frame
  const renderFrame = useCallback(async (): Promise<void> => {
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;

    if (!canvas || !renderer) return;

    // Get active clip at current time
    const activeClip = getActiveClip(currentTime);

    if (activeClip) {
      const video = getVideoForClip(activeClip);

      if (video && video.readyState >= video.HAVE_CURRENT_DATA) {
        // Render video with transforms
        renderer.render(video, activeClip.transform, activeClip.opacity ?? 1.0);
      } else {
        // Video not ready yet - keep last frame (don't clear)
        // This prevents flashing during transitions
      }
    } else {
      // No active clip - clear canvas
      renderer.clear();
    }
  }, [currentTime, getActiveClip, getVideoForClip]);

  // Seek to a specific time
  const seek = useCallback(async (time: number): Promise<void> => {
    const activeClip = getActiveClip(time);
    if (!activeClip) return;

    const video = getVideoForClip(activeClip);
    if (!video) return;

    const clipProgress = time - activeClip.timelineStart;
    const sourceTime = activeClip.sourceStart + clipProgress;

    // Seek to the correct time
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
  }, [getActiveClip, getVideoForClip, renderFrame]);

  // Expose RenderSurface interface
  const renderSurfaceImpl: RenderSurface = {
    canvas: canvasRef.current!,
    width,
    height,
    seek,
    renderFrame,
  };

  useImperativeHandle(ref, () => renderSurfaceImpl, [width, height, seek, renderFrame]);

  // Register with PlayerContext and global API
  useEffect(() => {
    if (canvasRef.current) {
      const surface: RenderSurface = {
        canvas: canvasRef.current,
        width,
        height,
        seek,
        renderFrame,
      };

      renderSurface.current = surface;
      registerRenderSurface(surface);
    }

    return () => {
      renderSurface.current = null;
      registerRenderSurface(null);
    };
  }, [renderSurface, width, height, seek, renderFrame]);

  // Handle clip changes and seeking
  useEffect(() => {
    const activeClip = getActiveClip(currentTime);
    if (!activeClip) {
      activeClipRef.current = null;
      return;
    }

    const video = getVideoForClip(activeClip);
    if (!video) return;

    const clipProgress = currentTime - activeClip.timelineStart;
    const sourceTime = activeClip.sourceStart + clipProgress;

    // Check if clip changed
    const clipChanged = activeClipRef.current?.id !== activeClip.id;

    // Check if user seeked (large time jump)
    const timeSinceLastSync = Math.abs(currentTime - lastSyncTimeRef.current);
    const userSeeked = timeSinceLastSync > 1.0;

    if (clipChanged) {
      activeClipRef.current = activeClip;
      lastSyncTimeRef.current = currentTime;
      video.currentTime = sourceTime;
      console.log('Clip changed to:', activeClip.id, 'seeking to:', sourceTime);
    } else if (userSeeked) {
      lastSyncTimeRef.current = currentTime;
      video.currentTime = sourceTime;
      console.log('User seeked to:', currentTime, 'video time:', sourceTime);
    }
  }, [currentTime, getActiveClip, getVideoForClip]);

  // Handle play/pause and video sync
  useEffect(() => {
    const activeClip = getActiveClip(currentTime);
    if (!activeClip) return;

    const video = getVideoForClip(activeClip);
    if (!video) return;

    if (isPlaying) {
      // Start playing
      if (video.paused) {
        video.play().catch(() => {});
      }

      // Pause all other videos
      videoPoolRef.current.forEach((v) => {
        if (v !== video && !v.paused) {
          v.pause();
        }
      });

      // Sync player time FROM video during playback
      const handleTimeUpdate = () => {
        const currentClip = getActiveClip(currentTime);
        if (currentClip?.id === activeClip.id) {
          const videoTime = video.currentTime;
          const timelineTime = activeClip.timelineStart + (videoTime - activeClip.sourceStart);

          // Keep track of last sync to avoid circular updates
          lastSyncTimeRef.current = timelineTime;
          setCurrentTime(timelineTime);
        }
      };

      video.addEventListener('timeupdate', handleTimeUpdate);
      return () => {
        video.removeEventListener('timeupdate', handleTimeUpdate);
      };
    } else {
      // Pause video
      if (!video.paused) {
        video.pause();
      }
    }
  }, [isPlaying, currentTime, getActiveClip, getVideoForClip, setCurrentTime]);

  // Continuous frame rendering loop
  useEffect(() => {
    const animate = () => {
      renderFrame();
      renderFrameAnimationRef.current = requestAnimationFrame(animate);
    };

    renderFrameAnimationRef.current = requestAnimationFrame(animate);

    return () => {
      if (renderFrameAnimationRef.current) {
        cancelAnimationFrame(renderFrameAnimationRef.current);
      }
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
