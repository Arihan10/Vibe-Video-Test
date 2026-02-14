'use client';

import React, { useState } from 'react';
import type { Effect } from '@/lib/types';
import { getEffectDefinition } from '@/lib/effects-registry';

interface TimelineEffectProps {
  effect: Effect;
  duration: number;
  isActive: boolean;
  onClick: () => void;
  onDoubleClick: () => void;
  onDrag: (newStart: number, newEnd: number) => void;
  onResize: (newStart: number, newEnd: number) => void;
  otherEffects: Effect[];
}

export default function TimelineEffect({
  effect,
  duration,
  isActive,
  onClick,
  onDoubleClick,
  onDrag,
  onResize,
  otherEffects,
}: TimelineEffectProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState<'left' | 'right' | null>(null);
  const [hasCollision, setHasCollision] = useState(false);

  const left = (effect.timelineStart / duration) * 100;
  const width = ((effect.timelineEnd - effect.timelineStart) / duration) * 100;
  const effectDuration = effect.timelineEnd - effect.timelineStart;

  const effectDef = getEffectDefinition(effect.type);

  // Check for collision with other effects
  const checkCollision = (newStart: number, newEnd: number): boolean => {
    return otherEffects.some(otherEffect => {
      if (otherEffect.id === effect.id) return false;
      return (
        (newStart >= otherEffect.timelineStart && newStart < otherEffect.timelineEnd) ||
        (newEnd > otherEffect.timelineStart && newEnd <= otherEffect.timelineEnd) ||
        (newStart <= otherEffect.timelineStart && newEnd >= otherEffect.timelineEnd)
      );
    });
  };

  // Clamp position to avoid collision
  const clampPosition = (targetStart: number, targetEnd: number): { start: number; end: number } => {
    let clampedStart = targetStart;
    let clampedEnd = targetEnd;

    if (clampedStart < 0) {
      clampedStart = 0;
      clampedEnd = effectDuration;
    }

    if (!checkCollision(clampedStart, clampedEnd)) {
      return { start: clampedStart, end: clampedEnd };
    }

    const sortedEffects = [...otherEffects]
      .filter(e => e.id !== effect.id)
      .sort((a, b) => a.timelineStart - b.timelineStart);

    for (const otherEffect of sortedEffects) {
      const collides = (
        (clampedStart >= otherEffect.timelineStart && clampedStart < otherEffect.timelineEnd) ||
        (clampedEnd > otherEffect.timelineStart && clampedEnd <= otherEffect.timelineEnd) ||
        (clampedStart <= otherEffect.timelineStart && clampedEnd >= otherEffect.timelineEnd)
      );

      if (collides) {
        const originalStart = effect.timelineStart;
        const dragDirection = targetStart - originalStart;

        if (dragDirection > 0) {
          clampedStart = otherEffect.timelineStart - effectDuration;
          clampedEnd = otherEffect.timelineStart;
        } else {
          clampedStart = otherEffect.timelineEnd;
          clampedEnd = otherEffect.timelineEnd + effectDuration;
        }

        if (clampedStart < 0) {
          clampedStart = 0;
          clampedEnd = effectDuration;
        }

        if (checkCollision(clampedStart, clampedEnd)) {
          return { start: effect.timelineStart, end: effect.timelineEnd };
        }
      }
    }

    return { start: clampedStart, end: clampedEnd };
  };

  const handleResizeMouseDown = (e: React.MouseEvent, edge: 'left' | 'right') => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onClick();
    setIsResizing(edge);

    const timelineElement = e.currentTarget.parentElement?.parentElement;
    if (!timelineElement) return;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!timelineElement) return;
      const rect = timelineElement.getBoundingClientRect();
      const deltaX = moveEvent.clientX - e.clientX;
      const deltaTime = (deltaX / rect.width) * duration;

      if (edge === 'left') {
        const newStart = Math.max(0, effect.timelineStart + deltaTime);
        onResize(newStart, effect.timelineEnd);
      } else {
        const newEnd = effect.timelineEnd + deltaTime;
        onResize(effect.timelineStart, newEnd);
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
    if (e.button !== 0) return;
    if (isResizing) return;

    e.stopPropagation();
    onClick();
    setIsDragging(true);

    const timelineElement = e.currentTarget.parentElement;
    if (!timelineElement) return;

    const startX = e.clientX;
    const startTime = effect.timelineStart;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!timelineElement) return;
      const rect = timelineElement.getBoundingClientRect();
      const deltaX = moveEvent.clientX - startX;
      const deltaTime = (deltaX / rect.width) * duration;
      const newStart = startTime + deltaTime;
      const newEnd = newStart + effectDuration;

      const { start, end } = clampPosition(newStart, newEnd);
      const collision = checkCollision(start, end);
      setHasCollision(collision && (start !== effect.timelineStart || end !== effect.timelineEnd));

      onDrag(start, end);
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

  // Color scheme based on effect type
  const getColorClass = () => {
    if (isDragging && hasCollision) return 'bg-yellow-600/80 border-yellow-400';
    if (isDragging || isResizing) return 'bg-purple-600/80 border-purple-300';
    if (isActive) return 'bg-purple-500/80 border-purple-400';

    switch (effectDef?.category) {
      case 'text':
        return 'bg-gradient-to-r from-purple-600/70 to-pink-600/70 border-purple-500';
      case 'visual':
        return 'bg-gradient-to-r from-green-600/70 to-teal-600/70 border-green-500';
      case 'audio':
        return 'bg-gradient-to-r from-orange-600/70 to-red-600/70 border-orange-500';
      default:
        return 'bg-gradient-to-r from-gray-600/70 to-gray-700/70 border-gray-500';
    }
  };

  return (
    <div
      onMouseDown={handleMouseDown}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onDoubleClick();
      }}
      className={`absolute h-full rounded overflow-hidden ${isResizing ? 'cursor-ew-resize' : 'cursor-move'} select-none border-2 ${getColorClass()}`}
      style={{
        left: `${left}%`,
        width: `${width}%`,
        transition: 'opacity 150ms, border-color 150ms'
      }}
    >
      {/* Left resize handle */}
      <div
        onMouseDown={(e) => handleResizeMouseDown(e, 'left')}
        className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/20 z-20"
        onClick={(e) => e.stopPropagation()}
      />

      {/* Right resize handle */}
      <div
        onMouseDown={(e) => handleResizeMouseDown(e, 'right')}
        className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/20 z-20"
        onClick={(e) => e.stopPropagation()}
      />

      {/* Effect label */}
      <div className="absolute inset-0 z-10 flex items-center px-2">
        <span className="text-xs mr-1">{effectDef?.icon}</span>
        <span className="text-xs text-white font-medium truncate pointer-events-none drop-shadow-md">
          {effectDef?.name || effect.type}
        </span>
      </div>
    </div>
  );
}
