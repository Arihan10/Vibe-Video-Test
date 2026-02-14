'use client';

import { useEffect, useRef, useCallback, forwardRef, useImperativeHandle } from 'react';
import { usePlayer } from '@/contexts/PlayerContext';
import { useEditor } from '@/contexts/EditorContext';
import type { RenderSurface } from '@/lib/export-contract';
import type { Clip } from '@/lib/types';

const VideoPreview = forwardRef<RenderSurface>((props, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const renderFrameAnimationRef = useRef<number | null>(null);

  const { currentTime, isPlaying, play, pause } = usePlayer();
  const { getActiveClip } = useEditor();

  const width = 540;
  const height = 960;

  // Render a single frame
  const renderFrame = useCallback(async (): Promise<void> => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear canvas
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, width, height);

    // Get active clip at current time
    const activeClip = getActiveClip(currentTime);

    if (activeClip && video.readyState >= video.HAVE_CURRENT_DATA) {
      // Apply transformations
      ctx.save();
      ctx.globalAlpha = activeClip.opacity ?? 1.0;

      // Transform from center
      ctx.translate(width / 2, height / 2);
      ctx.scale(activeClip.transform.scale, activeClip.transform.scale);
      ctx.rotate((activeClip.transform.rotation * Math.PI) / 180);
      ctx.translate(-width / 2, -height / 2);
      ctx.translate(activeClip.transform.x, activeClip.transform.y);

      // Draw video frame
      ctx.drawImage(video, 0, 0, width, height);
      ctx.restore();
    } else {
      // No active clip - show placeholder
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#666';
      ctx.font = '16px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('Drop a video or import to get started', width / 2, height / 2);
    }
  }, [currentTime, getActiveClip, width, height]);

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
    const targetSrc = window.location.origin + activeClip.src;

    if (currentSrc !== targetSrc && activeClip.src !== '/placeholder-video.mp4') {
      video.src = activeClip.src;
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
  useImperativeHandle(ref, () => ({
    canvas: canvasRef.current!,
    width,
    height,
    seek,
    renderFrame,
  }), [width, height, seek, renderFrame]);

  // Update video source when active clip changes
  useEffect(() => {
    const activeClip = getActiveClip(currentTime);
    const video = videoRef.current;

    if (activeClip && video) {
      const sourceTime = activeClip.sourceStart + (currentTime - activeClip.timelineStart);
      const currentSrc = video.src;
      const targetSrc = window.location.origin + activeClip.src;

      if (currentSrc !== targetSrc && activeClip.src !== '/placeholder-video.mp4') {
        video.src = activeClip.src;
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
        className="hidden"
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
