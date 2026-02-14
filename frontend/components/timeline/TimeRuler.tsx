'use client';

import React, { useRef } from 'react';

interface TimeRulerProps {
  duration: number;
  onSeek: (time: number) => void;
  rulerRef?: React.RefObject<HTMLDivElement | null>;
  zoom?: number;
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function TimeRuler({ duration, onSeek, rulerRef: externalRulerRef, zoom = 5.0 }: TimeRulerProps) {
  const internalRulerRef = useRef<HTMLDivElement | null>(null);
  const rulerRef = externalRulerRef || internalRulerRef;

  // Determine major marker interval based on zoom level
  let majorInterval: number;

  if (zoom >= 20.0) {
    majorInterval = 1;
  } else if (zoom >= 15.0) {
    majorInterval = 2;
  } else if (zoom >= 10.0) {
    majorInterval = 5;
  } else if (zoom >= 5.0) {
    majorInterval = 10;
  } else {
    majorInterval = 30;
  }

  const majorMarkers: number[] = [];
  const secondMarkers: number[] = [];
  const halfSecondMarkers: number[] = [];
  const tenthSecondMarkers: number[] = [];

  // Create major markers with labels
  for (let i = 0; i <= duration; i += majorInterval) {
    majorMarkers.push(i);
  }

  // Always create second markers (1 second intervals)
  for (let i = 0; i <= duration; i += 1) {
    if (!majorMarkers.includes(i)) {
      secondMarkers.push(i);
    }
  }

  // Create half-second markers at 200% zoom and above
  if (zoom >= 10.0) {
    for (let i = 0.5; i <= duration; i += 0.5) {
      // Skip if this is already a second or major marker
      if (i % 1 !== 0) {
        halfSecondMarkers.push(i);
      }
    }
  }

  // Create tenth-second markers at 450% zoom and above
  if (zoom >= 22.5) {
    for (let i = 0.1; i <= duration; i += 0.1) {
      // Skip if this is already a second, half-second, or major marker
      const roundedTime = Math.round(i * 10) / 10;
      if (roundedTime % 1 !== 0 && roundedTime % 0.5 !== 0) {
        tenthSecondMarkers.push(roundedTime);
      }
    }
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
        {/* Major markers with labels */}
        {majorMarkers.map((time) => {
          const position = (time / duration) * 100;
          return (
            <div
              key={`major-${time}`}
              className="absolute top-0 h-full flex flex-col items-center pointer-events-none -translate-x-1/2"
              style={{ left: `${position}%` }}
            >
              <div className="w-px h-3 bg-gray-500" />
              <span className="text-[11px] text-gray-300 mt-0.5 font-medium whitespace-nowrap">
                {formatTime(time)}
              </span>
            </div>
          );
        })}
        {/* Second markers without labels */}
        {secondMarkers.map((time) => {
          const position = (time / duration) * 100;
          return (
            <div
              key={`second-${time}`}
              className="absolute top-0 flex flex-col items-center pointer-events-none -translate-x-1/2"
              style={{ left: `${position}%` }}
            >
              <div className="w-px h-1.5 bg-gray-600" />
            </div>
          );
        })}
        {/* Half-second markers (200% zoom and above) */}
        {halfSecondMarkers.map((time) => {
          const position = (time / duration) * 100;
          return (
            <div
              key={`half-${time}`}
              className="absolute top-0 flex flex-col items-center pointer-events-none -translate-x-1/2"
              style={{ left: `${position}%` }}
            >
              <div className="w-px h-1 bg-gray-700" />
            </div>
          );
        })}
        {/* Tenth-second markers (450% zoom and above) */}
        {tenthSecondMarkers.map((time) => {
          const position = (time / duration) * 100;
          return (
            <div
              key={`tenth-${time}`}
              className="absolute top-0 flex flex-col items-center pointer-events-none -translate-x-1/2"
              style={{ left: `${position}%` }}
            >
              <div className="w-px h-0.5 bg-gray-700/50" />
            </div>
          );
        })}
      </div>
    </div>
  );
}
