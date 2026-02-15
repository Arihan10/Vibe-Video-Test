'use client';

import React, { createContext, useContext, useState, useRef, useCallback } from 'react';
import type { Clip } from '@/lib/types';
import type { RenderSurface } from '@/lib/export';

interface PlayerState {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  currentClip: Clip | null;
  seekVersion: number;
  renderSurface: React.MutableRefObject<RenderSurface | null>;
  play: () => void;
  pause: () => void;
  seek: (time: number) => void;
  setCurrentTime: (time: number) => void;
  reportPlaybackTime: (time: number) => void;
  setDuration: (duration: number) => void;
  setCurrentClip: (clip: Clip | null) => void;
}

const PlayerContext = createContext<PlayerState | undefined>(undefined);

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTimeState] = useState(0);
  const [duration, setDuration] = useState(100);
  const [currentClip, setCurrentClip] = useState<Clip | null>(null);
  const [seekVersion, setSeekVersion] = useState(0);

  const renderSurface = useRef<RenderSurface | null>(null);

  const play = useCallback(() => setIsPlaying(true), []);
  const pause = useCallback(() => setIsPlaying(false), []);

  // User-initiated seek: updates time and signals VideoPreview to resync
  const seek = useCallback((time: number) => {
    const clampedTime = Math.max(0, Math.min(time, duration));
    setCurrentTimeState(clampedTime);
    setSeekVersion(v => v + 1);
  }, [duration]);

  // Backward-compatible alias (used by timeline scrubbing, etc.)
  const setCurrentTime = useCallback((time: number) => seek(time), [seek]);

  // Playback-driven time update: updates UI state without triggering video resync
  const reportPlaybackTime = useCallback((time: number) => {
    setCurrentTimeState(time);
  }, []);

  const value: PlayerState = {
    isPlaying,
    currentTime,
    duration,
    currentClip,
    seekVersion,
    renderSurface,
    play,
    pause,
    seek,
    setCurrentTime,
    reportPlaybackTime,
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
