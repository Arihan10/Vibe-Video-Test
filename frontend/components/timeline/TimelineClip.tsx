'use client';

import React, { useState } from 'react';
import type { Clip, AudioProperties } from '@/lib/types';
import AudioWaveform from './AudioWaveform';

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
  thumbnails?: string[]; // Thumbnail preview images (one per second of entire video)
  segmentSourceStart?: number; // Start time of segment in source video (for thumbnail indexing)
  onAudioUpdate?: (audioProps: Partial<AudioProperties>) => void; // Update audio properties
  sourcePath?: string; // Path to source video file (for waveform)
}

export default function TimelineClip({ clip, duration, isActive, onClick, onDrag, onRename, onResize, otherClips, segmentDuration, thumbnails, segmentSourceStart = 0, onAudioUpdate, sourcePath }: TimelineClipProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState<'left' | 'right' | null>(null);
  const [hasCollision, setHasCollision] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(clip.id);
  const left = (clip.timelineStart / duration) * 100;
  const width = ((clip.timelineEnd - clip.timelineStart) / duration) * 100;
  const clipDuration = clip.timelineEnd - clip.timelineStart;

  // Calculate thumbnail display
  const trimStart = clip.trimStart ?? 0;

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

      const snapThreshold = 0.1; // Snap within 0.1 seconds

      if (edge === 'left') {
        // Resizing from left: changes timelineStart and trimStart
        let newTimelineStart = Math.max(0, clip.timelineStart + deltaTime);

        // Collision detection: don't allow overlapping other clips
        otherClips.forEach(otherClip => {
          if (otherClip.id === clip.id) return;

          // If resizing left would overlap with this clip, clamp to its end
          if (newTimelineStart < otherClip.timelineEnd && clip.timelineEnd > otherClip.timelineStart) {
            // This clip overlaps with otherClip, so clamp newTimelineStart
            if (newTimelineStart < otherClip.timelineEnd) {
              newTimelineStart = otherClip.timelineEnd;
            }
          }
        });

        // Snap to other clips
        otherClips.forEach(otherClip => {
          if (otherClip.id === clip.id) return;
          // Snap to other clip's end
          if (Math.abs(newTimelineStart - otherClip.timelineEnd) < snapThreshold) {
            newTimelineStart = otherClip.timelineEnd;
          }
        });

        // Snap to timeline start
        if (Math.abs(newTimelineStart) < snapThreshold) {
          newTimelineStart = 0;
        }

        const timelineDelta = newTimelineStart - clip.timelineStart;

        // Calculate new trim start (can go negative to extend before segment start)
        const newTrimStart = currentTrimStart + timelineDelta;

        // Only resize if we're not making the clip too small
        if (currentTrimEnd - newTrimStart >= 0.1) {
          if (onResize) {
            onResize(newTimelineStart, clip.timelineEnd, newTrimStart, currentTrimEnd);
          }
        }
      } else {
        // Resizing from right: changes timelineEnd and trimEnd
        let newTimelineEnd = clip.timelineEnd + deltaTime;

        // Collision detection: don't allow overlapping other clips
        otherClips.forEach(otherClip => {
          if (otherClip.id === clip.id) return;

          // If resizing right would overlap with this clip, clamp to its start
          if (newTimelineEnd > otherClip.timelineStart && clip.timelineStart < otherClip.timelineEnd) {
            // This clip overlaps with otherClip, so clamp newTimelineEnd
            if (newTimelineEnd > otherClip.timelineStart) {
              newTimelineEnd = otherClip.timelineStart;
            }
          }
        });

        // Snap to other clips
        otherClips.forEach(otherClip => {
          if (otherClip.id === clip.id) return;
          // Snap to other clip's start
          if (Math.abs(newTimelineEnd - otherClip.timelineStart) < snapThreshold) {
            newTimelineEnd = otherClip.timelineStart;
          }
        });

        const timelineDelta = newTimelineEnd - clip.timelineEnd;

        // Calculate new trim end (allow extending beyond segment - Timeline will handle segment extension)
        const newTrimEnd = currentTrimEnd + timelineDelta;

        // Only resize if we're not making the clip too small
        if (newTrimEnd - currentTrimStart >= 0.1) {
          if (onResize) {
            onResize(clip.timelineStart, newTimelineEnd, currentTrimStart, newTrimEnd);
          }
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
    console.log('👆 TimelineClip mouseDown:', { clipId: clip.id, button: e.button, isEditing, isResizing });
    if (e.button !== 0) return; // Only left click
    if (isEditing) return; // Don't drag while editing
    if (isResizing) return; // Don't drag while resizing

    e.stopPropagation();
    onClick();
    setIsDragging(true);
    console.log('🎬 Starting drag for clip:', clip.id);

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
      console.log('🖱️ TimelineClip drag:', {
        clipId: clip.id,
        targetStart,
        validPosition,
        wouldCollide,
      });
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
      className={`absolute h-full rounded overflow-hidden ${isEditing ? 'cursor-text' : isResizing ? 'cursor-ew-resize' : 'cursor-move'} select-none ${
        isDragging && hasCollision
          ? 'border-2 border-yellow-400 opacity-80'
          : isDragging || isResizing
          ? 'border-2 border-blue-300 opacity-80'
          : isActive
          ? 'border-2 border-blue-400'
          : 'border border-[#3a8ba5]'
      }`}
      style={{
        left: `${left}%`,
        width: `${width}%`,
        transition: 'opacity 150ms, border-color 150ms'
      }}
    >
      {/* Thumbnail background */}
      {thumbnails && thumbnails.length > 0 && (
        <div className="absolute inset-0 overflow-hidden">
          <div className="flex h-full" style={{ position: 'relative' }}>
            {(() => {
              const thumbnailInterval = 1.0; // Thumbnails generated every 1 second

              // Calculate thumbnail width as a percentage of the clip
              // Each thumbnail represents 1 second, so its width should be (1 second / clipDuration) * 100%
              const thumbnailWidthPercent = (thumbnailInterval / clipDuration) * 100;

              // Convert trimStart (relative to segment) to absolute video time
              const absoluteStartTime = segmentSourceStart + trimStart;

              // Calculate which thumbnail to start from
              const startThumbnailIndex = Math.floor(absoluteStartTime / thumbnailInterval);

              // Calculate the offset within the first thumbnail
              // If trimStart is 2.7s and thumbnails are at 0s, 1s, 2s, 3s...
              // We start at thumbnail index 2, but need to offset by -0.7s worth of percentage
              const firstThumbnailTime = startThumbnailIndex * thumbnailInterval;
              const offsetWithinFirstThumbnail = absoluteStartTime - firstThumbnailTime;
              const leftOffsetPercent = -(offsetWithinFirstThumbnail / thumbnailInterval) * thumbnailWidthPercent;

              // Calculate how many thumbnails we need to fill the clip width
              const thumbnailsNeeded = Math.ceil(clipDuration / thumbnailInterval) + 2; // +2 for partial thumbnails at edges

              const thumbnailsToShow: string[] = [];
              for (let i = 0; i < thumbnailsNeeded; i++) {
                const thumbnailIndex = startThumbnailIndex + i;
                if (thumbnailIndex >= 0 && thumbnailIndex < thumbnails.length) {
                  thumbnailsToShow.push(thumbnails[thumbnailIndex]);
                }
              }

              return (
                <div
                  className="flex h-full"
                  style={{
                    position: 'relative',
                    left: `${leftOffsetPercent}%`
                  }}
                >
                  {thumbnailsToShow.map((thumb, idx) => (
                    <img
                      key={idx}
                      src={thumb}
                      alt=""
                      className="h-full object-cover flex-shrink-0"
                      style={{ width: `${thumbnailWidthPercent}%` }}
                    />
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Audio waveform - disabled to show thumbnails clearly */}
      {/* {clip.audio && sourcePath && (
        <AudioWaveform
          src={sourcePath}
          sourceStart={clip.trimStart ?? 0}
          sourceEnd={clip.trimEnd ?? clipDuration}
          muted={clip.audio.muted}
          gain={clip.audio.gain}
          fadeIn={clip.audio.fadeIn}
          fadeOut={clip.audio.fadeOut}
        />
      )} */}

      {/* Colored overlay - very subtle tint */}
      <div
        className={`absolute inset-0 ${
          isDragging && hasCollision
            ? 'bg-yellow-600/30'
            : isDragging || isResizing
            ? 'bg-blue-600/20'
            : isActive
            ? 'bg-blue-500/10'
            : 'bg-gradient-to-r from-[#4a9bb5]/5 to-[#5ab3d1]/5'
        }`}
        style={{ transition: 'background-color 150ms' }}
      />
      {/* Left resize handle */}
      {onResize && segmentDuration !== undefined && (
        <div
          onMouseDown={(e) => handleResizeMouseDown(e, 'left')}
          className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/20 z-20"
          onClick={(e) => e.stopPropagation()}
        />
      )}

      {/* Right resize handle */}
      {onResize && segmentDuration !== undefined && (
        <div
          onMouseDown={(e) => handleResizeMouseDown(e, 'right')}
          className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/20 z-20"
          onClick={(e) => e.stopPropagation()}
        />
      )}

      {/* Audio controls */}
      {clip.audio && onAudioUpdate && (
        <div className="absolute top-1 right-1 z-20">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onAudioUpdate({ muted: !clip.audio?.muted });
            }}
            className="p-1 rounded bg-black/50 hover:bg-black/70 transition-colors"
            title={clip.audio.muted ? 'Unmute audio' : 'Mute audio'}
          >
            {clip.audio.muted ? (
              <svg
                className="w-3 h-3 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2"
                />
              </svg>
            ) : (
              <svg
                className="w-3 h-3 text-blue-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"
                />
              </svg>
            )}
          </button>
        </div>
      )}

      {/* Clip label */}
      <div className="absolute inset-0 z-10 flex items-center">
        {isEditing ? (
          <input
            type="text"
            value={editValue}
            onChange={handleNameChange}
            onBlur={handleNameBlur}
            onKeyDown={handleNameKeyDown}
            className="w-full h-full px-2 py-1 text-xs text-white font-medium bg-black/30 border-none outline-none focus:ring-0"
            autoFocus
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <div className="px-2 py-1 text-xs text-white font-medium truncate pointer-events-none drop-shadow-md">
            {clip.id}
          </div>
        )}
      </div>
    </div>
  );
}
