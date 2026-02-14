"use client"

import { useEffect, useRef, useState, useCallback } from "react";
import editData from "@/lib/sampleEdit.json";

type Clip = {
  id: string;
  src: string;
  sourceStart: number;
  sourceEnd: number;
  timelineStart: number;
  timelineEnd: number;
  transform: {
    x: number;
    y: number;
    scale: number;
    rotation: number;
  };
  opacity?: number;
};

export default function VideoPlayer() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration] = useState(editData.duration);
  const [currentClip, setCurrentClip] = useState<Clip | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const renderFrameRef = useRef<number | null>(null);

  // Find active clip at current time
  const getActiveClip = useCallback((time: number): Clip | null => {
    // Sort layers by zIndex (highest first for priority)
    const sortedLayers = [...editData.layers].sort((a, b) => b.zIndex - a.zIndex);

    for (const layer of sortedLayers) {
      for (const clip of layer.clips) {
        if (time >= clip.timelineStart && time < clip.timelineEnd) {
          return clip;
        }
      }
    }
    return null;
  }, []);

  // Update video source and time based on active clip
  useEffect(() => {
    const activeClip = getActiveClip(currentTime);
    if (activeClip && videoRef.current) {
      const sourceTime = activeClip.sourceStart + (currentTime - activeClip.timelineStart);

      // Check if we need to change the video source
      const currentSrc = videoRef.current.src;
      const targetSrc = window.location.origin + activeClip.src;

      if (currentSrc !== targetSrc) {
        videoRef.current.src = activeClip.src;
        videoRef.current.load();

        // Wait for video to be ready before seeking
        const handleLoadedData = () => {
          if (videoRef.current) {
            videoRef.current.currentTime = sourceTime;
          }
        };

        videoRef.current.addEventListener('loadeddata', handleLoadedData, { once: true });
      } else if (Math.abs(videoRef.current.currentTime - sourceTime) > 0.1) {
        videoRef.current.currentTime = sourceTime;
      }

      setCurrentClip(activeClip);
    }
  }, [currentTime, getActiveClip]);

  // Initialize first clip on mount
  useEffect(() => {
    const firstClip = getActiveClip(0);
    if (firstClip && videoRef.current) {
      videoRef.current.src = firstClip.src;
      videoRef.current.load();
      setCurrentClip(firstClip);
    }
  }, [getActiveClip]);

  // Playback loop
  useEffect(() => {
    if (isPlaying) {
      const animate = (timestamp: number) => {
        if (lastTimeRef.current) {
          const delta = (timestamp - lastTimeRef.current) / 1000;
          setCurrentTime((prev) => {
            const next = prev + delta;
            if (next >= duration) {
              setIsPlaying(false);
              return duration;
            }
            return next;
          });
        }
        lastTimeRef.current = timestamp;
        animationFrameRef.current = requestAnimationFrame(animate);
      };

      lastTimeRef.current = performance.now();
      animationFrameRef.current = requestAnimationFrame(animate);

      return () => {
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
        }
      };
    } else {
      lastTimeRef.current = 0;
    }
  }, [isPlaying, duration]);

  // Render video to canvas
  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const renderFrame = () => {
      if (video.readyState >= video.HAVE_CURRENT_DATA && currentClip) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Apply transform
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.scale(currentClip.transform.scale, currentClip.transform.scale);
        ctx.rotate((currentClip.transform.rotation * Math.PI) / 180);
        ctx.translate(-canvas.width / 2, -canvas.height / 2);
        ctx.translate(currentClip.transform.x, currentClip.transform.y);

        // Set opacity
        ctx.globalAlpha = currentClip.opacity ?? 1.0;

        // Draw video
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        ctx.restore();
      }
      renderFrameRef.current = requestAnimationFrame(renderFrame);
    };

    renderFrameRef.current = requestAnimationFrame(renderFrame);

    return () => {
      if (renderFrameRef.current) {
        cancelAnimationFrame(renderFrameRef.current);
      }
    };
  }, [currentClip]);

  const handlePlayPause = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTime = parseFloat(e.target.value);
    setCurrentTime(newTime);
    setIsPlaying(false);
  };

  const formatTime = (time: number) => {
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  };

  return (
    <div className="flex flex-col h-full bg-gray-950">
      {/* Video Display */}
      <div className="flex-1 flex items-center justify-center bg-black p-4">
        <div className="relative">
          <canvas
            ref={canvasRef}
            width={540}
            height={960}
            className="rounded border border-gray-700"
          />
          <video
            ref={videoRef}
            className="hidden"
            playsInline
            muted
            preload="auto"
            crossOrigin="anonymous"
          />
        </div>
      </div>

      {/* Controls */}
      <div className="p-4 bg-gray-900 border-t border-gray-800">
        <div className="flex items-center gap-4 mb-4">
          <button
            onClick={handlePlayPause}
            className="w-10 h-10 flex items-center justify-center rounded-full bg-blue-600 hover:bg-blue-700 text-white"
          >
            {isPlaying ? "⏸" : "▶"}
          </button>
          <span className="text-white text-sm font-mono">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        </div>

        {/* Timeline */}
        <div className="space-y-2">
          {/* Scrubber */}
          <div className="relative">
            <input
              type="range"
              min="0"
              max={duration}
              step="0.01"
              value={currentTime}
              onChange={handleScrub}
              className="w-full"
            />
          </div>

          {/* Timeline Layers */}
          <div className="space-y-1 mt-4">
            {editData.layers.map((layer) => (
              <div key={layer.id} className="relative h-12 bg-gray-800 rounded">
                <div className="absolute left-0 top-0 bottom-0 w-16 flex items-center justify-center text-xs text-gray-400 border-r border-gray-700">
                  {layer.id}
                </div>
                <div className="ml-16 relative h-full">
                  {layer.clips.map((clip) => {
                    const left = (clip.timelineStart / duration) * 100;
                    const width = ((clip.timelineEnd - clip.timelineStart) / duration) * 100;
                    const isActive = currentTime >= clip.timelineStart && currentTime < clip.timelineEnd;

                    return (
                      <div
                        key={clip.id}
                        className={`absolute top-1 bottom-1 rounded ${
                          isActive ? "bg-blue-500" : "bg-blue-700"
                        } border border-blue-400`}
                        style={{
                          left: `${left}%`,
                          width: `${width}%`,
                        }}
                      >
                        <div className="px-2 py-1 text-xs text-white truncate">
                          {clip.id}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Playhead indicator */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-red-500 pointer-events-none"
            style={{
              left: `${(currentTime / duration) * 100}%`,
              marginLeft: "4rem",
            }}
          />
        </div>
      </div>
    </div>
  );
}
