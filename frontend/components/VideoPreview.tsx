'use client';

import { useEffect, useRef, useCallback, forwardRef, useImperativeHandle } from 'react';
import { usePlayer } from '@/contexts/PlayerContext';
import { useEditor } from '@/contexts/EditorContext';
import type { RenderSurface } from '@/lib/export';
import { WebGLVideoRenderer } from '@/lib/webgl-renderer';
import { registerRenderSurface } from '@/lib/player-api';

const VideoPreview = forwardRef<RenderSurface>((_props, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rendererRef = useRef<WebGLVideoRenderer | null>(null);
  const renderFrameAnimationRef = useRef<number | null>(null);

  const { currentTime, isPlaying, play, pause, renderSurface } = usePlayer();
  const { getActiveClip } = useEditor();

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

  // Render a single frame
  const renderFrame = useCallback(async (): Promise<void> => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    const renderer = rendererRef.current;

    if (!canvas || !video || !renderer) return;

    // Get active clip at current time
    const activeClip = getActiveClip(currentTime);

    if (activeClip && video.readyState >= video.HAVE_CURRENT_DATA) {
      // Render video with transforms
      renderer.render(video, activeClip.transform, activeClip.opacity ?? 1.0);
    } else {
      // No active clip - clear canvas
      renderer.clear();
    }
  }, [currentTime, getActiveClip]);

  // Seek to a specific time
  const seek = useCallback(async (time: number): Promise<void> => {
    const video = videoRef.current;
    if (!video) return;

    const activeClip = getActiveClip(time);
    if (!activeClip) return;

    const clipProgress = time - activeClip.timelineStart;
    const sourceTime = activeClip.sourceStart + clipProgress;

    // Change video source if needed
    const currentSrc = video.src;
    // Handle blob URLs and relative paths correctly
    const targetSrc = activeClip.src.startsWith('blob:') || activeClip.src.startsWith('http')
      ? activeClip.src
      : window.location.origin + activeClip.src;

    if (currentSrc !== targetSrc && activeClip.src !== '/placeholder-video.mp4') {
      video.src = targetSrc;
      await new Promise<void>((resolve) => {
        video.onloadeddata = () => resolve();
      });
    }

    // Seek to the correct time
    if (Math.abs(video.currentTime - sourceTime) > 0.1) {
      video.currentTime = sourceTime;
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve();
      });
    }

    await renderFrame();
  }, [getActiveClip, renderFrame]);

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

  // Initialize video source on mount or when clip changes
  useEffect(() => {
    const activeClip = getActiveClip(0); // Get clip at time 0
    const video = videoRef.current;

    if (activeClip && video && !video.src) {
      const videoSrc = activeClip.src.startsWith('blob:') || activeClip.src.startsWith('http')
        ? activeClip.src
        : window.location.origin + activeClip.src;

      video.src = videoSrc;
      video.load();

      // Add error handler
      video.onerror = () => {
        console.error('Video failed to load:', video.error);
      };

      // Log when video is ready
      video.onloadeddata = () => {
        console.log('Video loaded successfully:', videoSrc);
      };
    }
  }, [getActiveClip]);

  // Update video source when active clip changes
  useEffect(() => {
    const activeClip = getActiveClip(currentTime);
    const video = videoRef.current;

    if (activeClip && video) {
      const sourceTime = activeClip.sourceStart + (currentTime - activeClip.timelineStart);
      const currentSrc = video.src;
      // Handle blob URLs and relative paths correctly
      const targetSrc = activeClip.src.startsWith('blob:') || activeClip.src.startsWith('http')
        ? activeClip.src
        : window.location.origin + activeClip.src;

      if (currentSrc !== targetSrc && activeClip.src !== '/placeholder-video.mp4') {
        video.src = targetSrc;
        video.load();
        video.onloadeddata = () => {
          video.currentTime = sourceTime;
        };
      } else if (Math.abs(video.currentTime - sourceTime) > 0.1) {
        video.currentTime = sourceTime;
      }
    }
  }, [currentTime, getActiveClip]);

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

  // Sync video playback with player state
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (isPlaying) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [isPlaying]);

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
      <video
        ref={videoRef}
        style={{ position: 'absolute', width: '1px', height: '1px', opacity: 0, pointerEvents: 'none' }}
        playsInline
        muted
        preload="auto"
        crossOrigin="anonymous"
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
