'use client';

import React, { useState } from 'react';
import type { Clip } from '@/lib/types';

interface TimelineClipProps {
  clip: Clip;
  duration: number;
  isActive: boolean;
  onClick: () => void;
  onDrag: (newStart: number, newEnd: number) => void;
  otherClips: Clip[]; // Other clips in the same layer for collision detection
}

export default function TimelineClip({ clip, duration, isActive, onClick, onDrag, otherClips }: TimelineClipProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [hasCollision, setHasCollision] = useState(false);
  const left = (clip.timelineStart / duration) * 100;
  const width = ((clip.timelineEnd - clip.timelineStart) / duration) * 100;
  const clipDuration = clip.timelineEnd - clip.timelineStart;

  const checkCollision = (newStart: number, newEnd: number): boolean => {
    // Check if the new position overlaps with any other clip in the same layer
    return otherClips.some(otherClip => {
      // Skip checking against self
      if (otherClip.id === clip.id) return false;

      // Check if ranges overlap
      return (
        (newStart >= otherClip.timelineStart && newStart < otherClip.timelineEnd) ||
        (newEnd > otherClip.timelineStart && newEnd <= otherClip.timelineEnd) ||
        (newStart <= otherClip.timelineStart && newEnd >= otherClip.timelineEnd)
      );
    });
  };

  const findNearestValidPosition = (targetStart: number): { start: number; end: number } => {
    let newStart = targetStart;
    let newEnd = newStart + clipDuration;

    // Constrain to lower bound (0)
    if (newStart < 0) {
      newStart = 0;
      newEnd = clipDuration;
    }

    // If no collision, return the position
    if (!checkCollision(newStart, newEnd)) {
      return { start: newStart, end: newEnd };
    }

    // Clamp against adjacent clips instead of snapping to gaps
    const sortedClips = [...otherClips]
      .filter(c => c.id !== clip.id)
      .sort((a, b) => a.timelineStart - b.timelineStart);

    let clampedStart = newStart;
    let clampedEnd = newEnd;

    // Check each clip for collision and clamp accordingly
    for (const otherClip of sortedClips) {
      // Check if we're colliding with this clip
      const collides = (
        (clampedStart >= otherClip.timelineStart && clampedStart < otherClip.timelineEnd) ||
        (clampedEnd > otherClip.timelineStart && clampedEnd <= otherClip.timelineEnd) ||
        (clampedStart <= otherClip.timelineStart && clampedEnd >= otherClip.timelineEnd)
      );

      if (collides) {
        // Determine which side to clamp to based on drag direction
        const originalStart = clip.timelineStart;
        const dragDirection = targetStart - originalStart;

        if (dragDirection > 0) {
          // Dragging right - clamp to left edge of obstacle
          clampedStart = otherClip.timelineStart - clipDuration;
          clampedEnd = otherClip.timelineStart;
        } else {
          // Dragging left - clamp to right edge of obstacle
          clampedStart = otherClip.timelineEnd;
          clampedEnd = otherClip.timelineEnd + clipDuration;
        }

        // Ensure we don't go below 0
        if (clampedStart < 0) {
          clampedStart = 0;
          clampedEnd = clipDuration;
        }

        // Recheck collision after clamping (in case we're sandwiched)
        if (checkCollision(clampedStart, clampedEnd)) {
          // If still colliding, return original position
          return { start: clip.timelineStart, end: clip.timelineEnd };
        }
      }
    }

    return { start: clampedStart, end: clampedEnd };
  };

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

      const targetStart = startTime + deltaTime;
      const targetEnd = targetStart + clipDuration;

      // Check collision only if not at the start
      const wouldCollide = targetStart >= 0 && checkCollision(Math.max(0, targetStart), targetEnd);
      setHasCollision(wouldCollide);

      const validPosition = findNearestValidPosition(targetStart);
      onDrag(validPosition.start, validPosition.end);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      setHasCollision(false);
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
        isDragging && hasCollision
          ? 'bg-yellow-600 border-2 border-yellow-400 opacity-80'
          : isDragging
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
