'use client';

import React from 'react';

interface TimeRulerProps {
  duration: number;
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function TimeRuler({ duration }: TimeRulerProps) {
  const markers: number[] = [];
  for (let i = 0; i <= duration; i += 10) {
    markers.push(i);
  }

  return (
    <div className="relative h-8 bg-[#1a1a1a] border-b border-gray-700">
      <div className="absolute left-0 w-24 h-full bg-[#1a1a1a] border-r border-gray-700" />
      <div className="relative ml-24 h-full">
        {markers.map((time) => {
          const position = (time / duration) * 100;
          return (
            <div
              key={time}
              className="absolute top-0 h-full flex flex-col items-center"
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
