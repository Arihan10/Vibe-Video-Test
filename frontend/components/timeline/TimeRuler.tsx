'use client';

import React, { useRef } from 'react';

interface TimeRulerProps {
  duration: number;
  onSeek: (time: number) => void;
  rulerRef?: React.RefObject<HTMLDivElement | null>;
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function TimeRuler({ duration, onSeek, rulerRef: externalRulerRef }: TimeRulerProps) {
  const internalRulerRef = useRef<HTMLDivElement | null>(null);
  const rulerRef = externalRulerRef || internalRulerRef;
  const markers: number[] = [];

  // Create markers every 10 seconds
  const markerInterval = 10;
  for (let i = 0; i <= duration; i += markerInterval) {
    markers.push(i);
  }

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!rulerRef.current) return;

    const calculateTime = (clientX: number) => {
      if (!rulerRef.current) return 0;
      const rect = rulerRef.current.getBoundingClientRect();
      const x = clientX - rect.left;
      const percentage = Math.max(0, Math.min(1, x / rect.width));
      return percentage * duration;
    };

    // Seek immediately on click
    onSeek(calculateTime(e.clientX));

    const handleMouseMove = (moveEvent: MouseEvent) => {
      onSeek(calculateTime(moveEvent.clientX));
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  return (
    <div className="relative h-8 bg-[#1a1a1a] border-b border-gray-700">
      <div className="absolute left-0 w-36 h-full bg-[#1a1a1a] border-r border-gray-700" />
      <div
        ref={rulerRef}
        className="relative ml-36 h-full cursor-pointer"
        onMouseDown={handleMouseDown}
      >
        {markers.map((time) => {
          const position = (time / duration) * 100;
          return (
            <div
              key={time}
              className="absolute top-0 h-full flex flex-col items-center pointer-events-none"
              style={{ left: `${position}%` }}
            >
              <div className="w-px h-2 bg-gray-600" />
              <span className="text-[11px] text-gray-400 mt-1">{formatTime(time)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
