'use client';

import React from 'react';

interface PlayheadProps {
  position: number;
}

export default function Playhead({ position }: PlayheadProps) {
  return (
    <div
      className="absolute top-0 bottom-0 w-0.5 bg-red-500 pointer-events-none z-10"
      style={{ left: `${position}%` }}
    >
      <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-0 h-0 border-l-4 border-r-4 border-t-4 border-l-transparent border-r-transparent border-t-red-500" />
    </div>
  );
}
