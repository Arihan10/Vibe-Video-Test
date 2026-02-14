'use client';

import React, { createContext, useContext, useState, useRef, useCallback, useEffect } from 'react';
import type { Clip } from '@/lib/types';
import type { RenderSurface } from '@/lib/export-contract';

interface PlayerState {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  currentClip: Clip | null;
  renderSurface: React.MutableRefObject<RenderSurface | null>;
  play: () => void;
  pause: () => void;
  seek: (time: number) => void;
  setCurrentTime: (time: number) => void;
  setDuration: (duration: number) => void;
  setCurrentClip: (clip: Clip | null) => void;
}

const PlayerContext = createContext<PlayerState | undefined>(undefined);

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTimeState] = useState(0);
  const [duration, setDuration] = useState(100);
  const [currentClip, setCurrentClip] = useState<Clip | null>(null);

  const animationFrameRef = useRef<number | undefined>(undefined);
  const lastTimeRef = useRef<number>(Date.now());
  const renderSurface = useRef<RenderSurface | null>(null);

  const playbackLoop = useCallback(() => {
    const now = Date.now();
    const delta = (now - lastTimeRef.current) / 1000;
    lastTimeRef.current = now;

    setCurrentTimeState((prevTime) => {
      const newTime = prevTime + delta;
      if (newTime >= duration) {
        setIsPlaying(false);
        return duration;
      }
      return newTime;
    });

    if (isPlaying) {
      animationFrameRef.current = requestAnimationFrame(playbackLoop);
    }
  }, [isPlaying, duration]);

  useEffect(() => {
    if (isPlaying) {
      lastTimeRef.current = Date.now();
      animationFrameRef.current = requestAnimationFrame(playbackLoop);
    } else {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    }

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [isPlaying, playbackLoop]);

  const play = useCallback(() => setIsPlaying(true), []);
  const pause = useCallback(() => setIsPlaying(false), []);
  const seek = useCallback((time: number) => {
    const clampedTime = Math.max(0, Math.min(time, duration));
    setCurrentTimeState(clampedTime);
    lastTimeRef.current = Date.now();
  }, [duration]);

  const setCurrentTime = useCallback((time: number) => seek(time), [seek]);

  const value: PlayerState = {
    isPlaying,
    currentTime,
    duration,
    currentClip,
    renderSurface,
    play,
    pause,
    seek,
    setCurrentTime,
    setDuration,
    setCurrentClip,
  };

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer() {
  const context = useContext(PlayerContext);
  if (context === undefined) {
    throw new Error('usePlayer must be used within a PlayerProvider');
  }
  return context;
}
