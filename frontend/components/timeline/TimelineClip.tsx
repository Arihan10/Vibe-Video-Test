'use client';

import React, { useState } from 'react';
import type { Clip } from '@/lib/types';

interface TimelineClipProps {
  clip: Clip;
  duration: number;
  isActive: boolean;
  onClick: () => void;
  onDrag: (newStart: number, newEnd: number) => void;
}

export default function TimelineClip({ clip, duration, isActive, onClick, onDrag }: TimelineClipProps) {
  const [isDragging, setIsDragging] = useState(false);
  const left = (clip.timelineStart / duration) * 100;
  const width = ((clip.timelineEnd - clip.timelineStart) / duration) * 100;
  const clipDuration = clip.timelineEnd - clip.timelineStart;

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return; // Only left click

    e.stopPropagation();
    onClick();
    setIsDragging(true);

    const startX = e.clientX;
    const startTime = clip.timelineStart;
    const timelineElement = e.currentTarget.parentElement?.parentElement;
    if (!timelineElement) return;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const rect = timelineElement.getBoundingClientRect();
      const deltaX = moveEvent.clientX - startX;
      const deltaTime = (deltaX / rect.width) * duration;

      let newStart = startTime + deltaTime;
      let newEnd = newStart + clipDuration;

      // Constrain to timeline bounds
      if (newStart < 0) {
        newStart = 0;
        newEnd = clipDuration;
      }
      if (newEnd > duration) {
        newEnd = duration;
        newStart = duration - clipDuration;
      }

      onDrag(newStart, newEnd);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  return (
    <div
      onMouseDown={handleMouseDown}
      className={`absolute h-full rounded cursor-move select-none ${
        isDragging
          ? 'bg-blue-600 border-2 border-blue-300 opacity-80'
          : isActive
          ? 'bg-blue-500 border-2 border-blue-400'
          : 'bg-gradient-to-r from-[#4a9bb5] to-[#5ab3d1] border border-[#3a8ba5]'
      }`}
      style={{
        left: `${left}%`,
        width: `${width}%`,
        transition: 'background-color 150ms, opacity 150ms, border-color 150ms'
      }}
    >
      <div className="px-2 py-1 text-xs text-white font-medium truncate pointer-events-none">
        {clip.id}
      </div>
    </div>
  );
}
