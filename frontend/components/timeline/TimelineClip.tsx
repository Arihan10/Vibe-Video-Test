'use client';

import React, { useState } from 'react';
import type { Clip } from '@/lib/types';

interface TimelineClipProps {
  clip: Clip;
  duration: number;
  isActive: boolean;
  onClick: () => void;
  onDrag: (newStart: number, newEnd: number) => void;
  onRename: (newId: string) => void;
  onResize?: (newStart: number, newEnd: number, newTrimStart: number, newTrimEnd: number) => void;
  otherClips: Clip[]; // Other clips in the same layer for collision detection
  segmentDuration?: number; // Duration of the source segment for resize constraints
}

export default function TimelineClip({ clip, duration, isActive, onClick, onDrag, onRename, onResize, otherClips, segmentDuration }: TimelineClipProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState<'left' | 'right' | null>(null);
  const [hasCollision, setHasCollision] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(clip.id);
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

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsEditing(true);
    setEditValue(clip.id);
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEditValue(e.target.value);
  };

  const handleNameBlur = () => {
    finishEditing();
  };

  const handleNameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      finishEditing();
    } else if (e.key === 'Escape') {
      setIsEditing(false);
      setEditValue(clip.id);
    }
  };

  const finishEditing = () => {
    const trimmedValue = editValue.trim();
    if (trimmedValue && trimmedValue !== clip.id) {
      onRename(trimmedValue);
    }
    setIsEditing(false);
  };

  const handleResizeMouseDown = (e: React.MouseEvent, edge: 'left' | 'right') => {
    if (e.button !== 0) return; // Only left click
    e.stopPropagation();
    onClick();
    setIsResizing(edge);

    if (!onResize || segmentDuration === undefined) {
      console.warn('Resize not available: missing onResize handler or segment duration');
      return;
    }

    const timelineElement = e.currentTarget.parentElement?.parentElement;
    if (!timelineElement) return;

    const currentTrimStart = clip.trimStart ?? 0;
    const currentTrimEnd = clip.trimEnd ?? segmentDuration;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!timelineElement) return;
      const rect = timelineElement.getBoundingClientRect();
      const deltaX = moveEvent.clientX - e.clientX;
      const deltaTime = (deltaX / rect.width) * duration;

      if (edge === 'left') {
        // Resizing from left: changes timelineStart and trimStart
        const newTimelineStart = Math.max(0, clip.timelineStart + deltaTime);
        const timelineDelta = newTimelineStart - clip.timelineStart;

        // Calculate new trim start (can't go below 0, can't exceed trimEnd)
        const newTrimStart = Math.max(0, Math.min(currentTrimEnd - 0.1, currentTrimStart + timelineDelta));

        // Clamp timeline start so clip duration matches available source
        const availableSourceDuration = currentTrimEnd - newTrimStart;
        const clampedTimelineStart = clip.timelineEnd - availableSourceDuration;

        if (onResize) {
          onResize(clampedTimelineStart, clip.timelineEnd, newTrimStart, currentTrimEnd);
        }
      } else {
        // Resizing from right: changes timelineEnd and trimEnd
        const newTimelineEnd = clip.timelineEnd + deltaTime;
        const timelineDelta = newTimelineEnd - clip.timelineEnd;

        // Calculate new trim end (can't go below trimStart, can't exceed segment duration)
        const newTrimEnd = Math.min(segmentDuration, Math.max(currentTrimStart + 0.1, currentTrimEnd + timelineDelta));

        // Clamp timeline end so clip duration matches available source
        const availableSourceDuration = newTrimEnd - currentTrimStart;
        const clampedTimelineEnd = clip.timelineStart + availableSourceDuration;

        if (onResize) {
          onResize(clip.timelineStart, clampedTimelineEnd, currentTrimStart, newTrimEnd);
        }
      }
    };

    const handleMouseUp = () => {
      setIsResizing(null);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return; // Only left click
    if (isEditing) return; // Don't drag while editing
    if (isResizing) return; // Don't drag while resizing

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
      onDoubleClick={handleDoubleClick}
      className={`absolute h-full rounded ${isEditing ? 'cursor-text' : isResizing ? 'cursor-ew-resize' : 'cursor-move'} select-none ${
        isDragging && hasCollision
          ? 'bg-yellow-600 border-2 border-yellow-400 opacity-80'
          : isDragging || isResizing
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
      {/* Left resize handle */}
      {onResize && segmentDuration !== undefined && (
        <div
          onMouseDown={(e) => handleResizeMouseDown(e, 'left')}
          className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/20 z-10"
          onClick={(e) => e.stopPropagation()}
        />
      )}

      {/* Right resize handle */}
      {onResize && segmentDuration !== undefined && (
        <div
          onMouseDown={(e) => handleResizeMouseDown(e, 'right')}
          className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/20 z-10"
          onClick={(e) => e.stopPropagation()}
        />
      )}

      {isEditing ? (
        <input
          type="text"
          value={editValue}
          onChange={handleNameChange}
          onBlur={handleNameBlur}
          onKeyDown={handleNameKeyDown}
          className="w-full h-full px-2 py-1 text-xs text-white font-medium bg-transparent border-none outline-none focus:ring-0"
          autoFocus
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        <div className="px-2 py-1 text-xs text-white font-medium truncate pointer-events-none">
          {clip.id}
        </div>
      )}
    </div>
  );
}
