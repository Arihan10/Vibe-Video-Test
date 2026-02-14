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

    // Constrain to timeline bounds first
    if (newStart < 0) {
      newStart = 0;
      newEnd = clipDuration;
    }
    if (newEnd > duration) {
      newEnd = duration;
      newStart = duration - clipDuration;
    }

    // If no collision, return the position
    if (!checkCollision(newStart, newEnd)) {
      return { start: newStart, end: newEnd };
    }

    // Find gaps between clips where this clip could fit
    const gaps: { start: number; end: number }[] = [];
    const sortedClips = [...otherClips].sort((a, b) => a.timelineStart - b.timelineStart);

    // Add gap at the beginning
    if (sortedClips.length === 0 || sortedClips[0].timelineStart >= clipDuration) {
      gaps.push({ start: 0, end: sortedClips[0]?.timelineStart ?? duration });
    }

    // Find gaps between clips
    for (let i = 0; i < sortedClips.length - 1; i++) {
      const gapStart = sortedClips[i].timelineEnd;
      const gapEnd = sortedClips[i + 1].timelineStart;
      if (gapEnd - gapStart >= clipDuration) {
        gaps.push({ start: gapStart, end: gapEnd });
      }
    }

    // Add gap at the end
    if (sortedClips.length > 0) {
      const lastClipEnd = sortedClips[sortedClips.length - 1].timelineEnd;
      if (duration - lastClipEnd >= clipDuration) {
        gaps.push({ start: lastClipEnd, end: duration });
      }
    }

    // Find the gap closest to the target position
    let closestGap = gaps[0];
    let minDistance = Math.abs(targetStart - (closestGap?.start ?? 0));

    for (const gap of gaps) {
      const distance = Math.abs(targetStart - gap.start);
      if (distance < minDistance) {
        minDistance = distance;
        closestGap = gap;
      }
    }

    if (closestGap) {
      // Snap to the closest valid position within the gap
      const snapStart = Math.max(closestGap.start, Math.min(targetStart, closestGap.end - clipDuration));
      return { start: snapStart, end: snapStart + clipDuration };
    }

    // No valid position found, return current position
    return { start: clip.timelineStart, end: clip.timelineEnd };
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
      let targetEnd = targetStart + clipDuration;

      // Constrain to bounds
      if (targetStart < 0) {
        targetEnd = clipDuration;
      } else if (targetEnd > duration) {
        targetEnd = duration;
      } else {
        targetEnd = targetStart + clipDuration;
      }

      const wouldCollide = checkCollision(Math.max(0, targetStart), Math.min(targetEnd, duration));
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
