'use client';

import React from 'react';
import type { Clip } from '@/lib/types';

interface TimelineClipProps {
  clip: Clip;
  duration: number;
  isActive: boolean;
  onClick: () => void;
}

export default function TimelineClip({ clip, duration, isActive, onClick }: TimelineClipProps) {
  const left = (clip.timelineStart / duration) * 100;
  const width = ((clip.timelineEnd - clip.timelineStart) / duration) * 100;

  return (
    <div
      onClick={onClick}
      className={`absolute h-full rounded cursor-pointer transition-all ${
        isActive
          ? 'bg-blue-500 border-2 border-blue-400'
          : 'bg-gradient-to-r from-[#4a9bb5] to-[#5ab3d1] border border-[#3a8ba5]'
      }`}
      style={{ left: `${left}%`, width: `${width}%` }}
    >
      <div className="px-2 py-1 text-xs text-white font-medium truncate">
        {clip.id}
      </div>
    </div>
  );
}
