'use client';

import React, { useRef, useState, useEffect } from 'react';
import { usePlayer } from '@/contexts/PlayerContext';
import { useEditor } from '@/contexts/EditorContext';
import type { AudioProperties, Effect, EditData, Layer, Clip } from '@/lib/types';
import TimelineHeader from './TimelineHeader';
import TimeRuler from './TimeRuler';
import TimelineLayer from './TimelineLayer';
import Playhead from './Playhead';
import EffectPropertiesModal from './EffectPropertiesModal';

interface TimelineProps {
  onUploadClick?: () => void;
  onExportClick?: () => void;
}

export default function Timeline({ onUploadClick, onExportClick }: TimelineProps) {
  const { currentTime, duration, seek, isPlaying } = usePlayer();
  const {
    editData,
    selectedClipId,
    selectedLayerId,
    selectedEffectId,
    selectClip,
    selectEffect,
    selectLayer,
    reorderLayer,
    updateClip,
    renameClip,
    updateEffect,
    setEditData,
    updateClipAudio,
    getSegment,
    updateSegment,
  } = useEditor();
  const timelineRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);
  const [timelineHeight, setTimelineHeight] = useState(240); // Default 240px
  const [isResizing, setIsResizing] = useState(false);
  const [zoom, setZoom] = useState(5.0); // Default zoom level (5.0 = 100% normalized)
  const [isDraggingDuration, setIsDraggingDuration] = useState(false);
  const [editingEffect, setEditingEffect] = useState<{ layerId: string; effect: Effect } | null>(null);
  const [draggedLayerId, setDraggedLayerId] = useState<string | null>(null);

  // Calculate virtual timeline duration (extend beyond current duration for infinite scroll)
  const maxClipEnd = Math.max(
    duration,
    ...editData.layers.flatMap(layer => [
      ...(layer.clips?.map(clip => clip.timelineEnd) || []),
      ...(layer.effects?.map(effect => effect.timelineEnd) || []),
    ]),
    60 // Minimum 60 seconds
  );
  const virtualDuration = Math.max(maxClipEnd + 60, 300); // Always show at least 60s extra, min 300s total

  // Auto-scroll timeline to follow playhead when playing
  useEffect(() => {
    if (!isPlaying || !scrollContainerRef.current || !timelineRef.current) return;

    const scrollContainer = scrollContainerRef.current;
    const timelineWidth = timelineRef.current.offsetWidth;
    const containerWidth = scrollContainer.offsetWidth;

    // Calculate playhead position in pixels
    const playheadPixels = (currentTime / virtualDuration) * timelineWidth;

    // Keep playhead centered when possible
    const targetScroll = playheadPixels - containerWidth / 2;

    // Smooth scroll to keep playhead visible
    if (playheadPixels < scrollContainer.scrollLeft || playheadPixels > scrollContainer.scrollLeft + containerWidth) {
      scrollContainer.scrollTo({
        left: Math.max(0, targetScroll),
        behavior: 'smooth'
      });
    }
  }, [currentTime, isPlaying, virtualDuration]);

  const handleClipClick = (layerId: string, clipId: string) => {
    selectClip(layerId, clipId);
  };

  const handleClipDrag = (layerId: string, clipId: string, newStart: number, newEnd: number) => {
    console.log('🎯 Timeline.handleClipDrag called:', { layerId, clipId, newStart, newEnd });
    updateClip(layerId, clipId, {
      timelineStart: newStart,
      timelineEnd: newEnd,
    });
  };

  const handleClipRename = (layerId: string, oldId: string, newId: string) => {
    renameClip(layerId, oldId, newId);
  };

  const handleClipResize = (layerId: string, clipId: string, newStart: number, newEnd: number, newTrimStart: number, newTrimEnd: number) => {
    // Find the clip and its segment
    const layer = editData.layers.find(l => l.id === layerId);
    const clip = layer?.clips?.find(c => c.id === clipId);

    if (!clip) return;

    const segment = getSegment(clip.segmentId);

    if (segment) {
      // Get the CURRENT absolute source positions for this clip
      const currentTrimStart = clip.trimStart ?? 0;
      const currentTrimEnd = clip.trimEnd ?? (segment.sourceEnd - segment.sourceStart);
      const currentAbsoluteStart = segment.sourceStart + currentTrimStart;
      const currentAbsoluteEnd = segment.sourceStart + currentTrimEnd;

      // Calculate how much the trim values changed
      const trimStartDelta = newTrimStart - currentTrimStart;
      const trimEndDelta = newTrimEnd - currentTrimEnd;

      // Apply the deltas to get new absolute positions
      const requestedSourceStart = currentAbsoluteStart + trimStartDelta;
      const requestedSourceEnd = currentAbsoluteEnd + trimEndDelta;

      // Clamp to video boundaries: sourceStart >= 0, sourceEnd <= video duration
      const videoDuration = segment.duration; // Actual video file duration

      if (!videoDuration) {
        console.warn(`⚠️  Segment ${clip.segmentId} has no duration info - cannot enforce video boundaries`);
      }

      const clampedSourceStart = Math.max(0, requestedSourceStart);
      const clampedSourceEnd = videoDuration !== undefined
        ? Math.min(videoDuration, requestedSourceEnd)
        : requestedSourceEnd;

      // Clamp the source end to video duration if needed
      const finalClampedSourceEnd = videoDuration !== undefined
        ? Math.min(clampedSourceEnd, videoDuration)
        : clampedSourceEnd;

      // Check if the clamped range is valid (has actual video content)
      const availableSourceDuration = finalClampedSourceEnd - clampedSourceStart;
      if (availableSourceDuration < 0.1) {
        console.log(`⛔ Blocked resize: no video content available in range [${clampedSourceStart.toFixed(2)}s - ${finalClampedSourceEnd.toFixed(2)}s]`);
        return;
      }

      // If the requested range was clamped, we need to adjust the timeline duration
      const wasClampedLeft = requestedSourceStart < 0;
      const wasClampedRight = videoDuration !== undefined && requestedSourceEnd > videoDuration;

      let finalNewStart = newStart;
      let finalNewEnd = newEnd;

      if (wasClampedLeft || wasClampedRight) {
        // Recalculate timeline positions to match the available source duration
        if (wasClampedLeft) {
          // Hit left boundary - keep end, adjust start
          finalNewEnd = clip.timelineEnd;
          finalNewStart = finalNewEnd - availableSourceDuration;
        } else if (wasClampedRight) {
          // Hit right boundary - keep start, adjust end
          finalNewStart = clip.timelineStart;
          finalNewEnd = finalNewStart + availableSourceDuration;
        }

        console.log(`⛔ Hit video boundary: adjusted timeline to [${finalNewStart.toFixed(2)}s - ${finalNewEnd.toFixed(2)}s] (${availableSourceDuration.toFixed(2)}s available)`);
      }

      console.log(`🎬 Resize attempt:
  - Segment ${clip.segmentId} duration: ${videoDuration?.toFixed(2) || 'unknown'}s
  - Requested source: [${requestedSourceStart.toFixed(2)}s - ${requestedSourceEnd.toFixed(2)}s]
  - Clamped source: [${clampedSourceStart.toFixed(2)}s - ${clampedSourceEnd.toFixed(2)}s]`);

      // Check if we need to extend the segment boundaries
      const newSegmentStart = Math.min(segment.sourceStart, clampedSourceStart);
      const newSegmentEnd = Math.max(segment.sourceEnd, finalClampedSourceEnd);

      if (newSegmentStart < segment.sourceStart || newSegmentEnd > segment.sourceEnd) {
        // Segment needs to be extended
        const segmentStartOffset = segment.sourceStart - newSegmentStart;

        // Calculate trim values relative to the NEW segment boundaries
        const finalTrimStart = clampedSourceStart - newSegmentStart;
        const finalTrimEnd = finalClampedSourceEnd - newSegmentStart;

        // SINGLE ATOMIC UPDATE: Update both segment AND clips together
        const updatedData: EditData = {
          ...editData,
          // Update segments
          segments: editData.segments?.map((s) => {
            if (s.id !== clip.segmentId) return s;
            return {
              ...s,
              sourceStart: newSegmentStart,
              sourceEnd: newSegmentEnd,
            };
          }),
          // Update clips
          layers: editData.layers.map((l: Layer): Layer => ({
            ...l,
            clips: l.clips?.map((c: Clip): Clip => {
              if (c.segmentId !== clip.segmentId) return c;

              // For the clip being resized, use the adjusted timeline positions
              if (c.id === clipId && l.id === layerId) {
                return {
                  ...c,
                  timelineStart: finalNewStart,
                  timelineEnd: finalNewEnd,
                  trimStart: finalTrimStart,
                  trimEnd: finalTrimEnd,
                };
              }

              // For other clips using the same segment, adjust trim offsets
              const adjustedTrimStart = (c.trimStart ?? 0) + segmentStartOffset;
              const adjustedTrimEnd = (c.trimEnd ?? (segment.sourceEnd - segment.sourceStart)) + segmentStartOffset;

              return {
                ...c,
                trimStart: adjustedTrimStart,
                trimEnd: adjustedTrimEnd,
              };
            }),
          })),
        };
        setEditData(updatedData);

        console.log(`📐 Extended segment ${clip.segmentId}: [${newSegmentStart.toFixed(2)}s - ${newSegmentEnd.toFixed(2)}s]`);
      } else {
        // No segment update needed, just update the clip
        // Recalculate trim values based on clamped source times
        const finalTrimStart = clampedSourceStart - segment.sourceStart;
        const finalTrimEnd = finalClampedSourceEnd - segment.sourceStart;

        updateClip(layerId, clipId, {
          timelineStart: finalNewStart,
          timelineEnd: finalNewEnd,
          trimStart: finalTrimStart,
          trimEnd: finalTrimEnd,
        });
      }
    } else {
      // No segment found, just update the clip with original values
      updateClip(layerId, clipId, {
        timelineStart: newStart,
        timelineEnd: newEnd,
        trimStart: newTrimStart,
        trimEnd: newTrimEnd,
      });
    }
  };

  const handleEffectClick = (layerId: string, effectId: string) => {
    selectEffect(layerId, effectId);
  };

  const handleEffectDrag = (layerId: string, effectId: string, newStart: number, newEnd: number) => {
    updateEffect(layerId, effectId, {
      timelineStart: newStart,
      timelineEnd: newEnd,
    });
  };

  const handleEffectResize = (layerId: string, effectId: string, newStart: number, newEnd: number) => {
    updateEffect(layerId, effectId, {
      timelineStart: newStart,
      timelineEnd: newEnd,
    });
  };

  const handleEffectDoubleClick = (layerId: string, effectId: string) => {
    const layer = editData.layers.find(l => l.id === layerId);
    const effect = layer?.effects?.find(e => e.id === effectId);
    if (effect) {
      setEditingEffect({ layerId, effect });
    }
  };

  const handleEffectPropertiesSave = (properties: Effect['properties']) => {
    if (!editingEffect) return;
    updateEffect(editingEffect.layerId, editingEffect.effect.id, { properties });
    setEditingEffect(null);
  };

  const handleAudioUpdate = (layerId: string, clipId: string, audioProps: Partial<AudioProperties>) => {
    updateClipAudio(layerId, clipId, audioProps);
  };

  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);

    const startY = e.clientY;
    const startHeight = timelineHeight;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaY = startY - moveEvent.clientY;
      const newHeight = Math.max(120, Math.min(600, startHeight + deltaY));
      setTimelineHeight(newHeight);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleZoomIn = () => {
    setZoom(prev => Math.min(25.0, prev + 1.25)); // Max 500%
  };

  const handleZoomOut = () => {
    setZoom(prev => Math.max(2.5, prev - 1.25)); // Min 50%
  };

  const handleDurationDragStart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingDuration(true);

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!rulerRef.current) return;

      // Use the same calculation as TimeRuler for perfect accuracy
      const rect = rulerRef.current.getBoundingClientRect();
      const x = moveEvent.clientX - rect.left;
      const percentage = Math.max(0, Math.min(1, x / rect.width));
      const newDuration = Math.max(1, percentage * virtualDuration);

      setEditData({
        ...editData,
        duration: newDuration,
      });
    };

    const handleMouseUp = () => {
      setIsDraggingDuration(false);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleLayerDragStart = (layerId: string) => {
    setDraggedLayerId(layerId);
  };

  const handleLayerDragOver = (layerId: string) => {
    // Visual feedback is handled by isDragOver state in TimelineLayer
  };

  const handleLayerDrop = (targetLayerId: string, targetIndex: number) => {
    if (draggedLayerId && draggedLayerId !== targetLayerId) {
      reorderLayer(draggedLayerId, targetIndex);
    }
    setDraggedLayerId(null);
  };

  const playheadPosition = (currentTime / virtualDuration) * 100;

  return (
    <div className="bg-[#0f0f0f] border-t border-gray-800 flex-shrink-0" style={{ height: `${timelineHeight}px` }}>
      {/* Resize handle */}
      <div
        onMouseDown={handleResizeStart}
        className={`h-1 w-full cursor-ns-resize hover:bg-blue-500 transition-colors ${isResizing ? 'bg-blue-500' : 'bg-gray-900'}`}
      />
      <div className="flex flex-col h-full overflow-hidden">
        <TimelineHeader onZoomIn={handleZoomIn} onZoomOut={handleZoomOut} zoom={zoom} onUploadClick={onUploadClick} onExportClick={onExportClick} />
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto overflow-x-auto scrollbar-thin scrollbar-thumb-gray-600 scrollbar-track-gray-900"
          style={{
            scrollbarWidth: 'thin',
            scrollbarColor: '#4b5563 #111827'
          }}
        >
          <div className="relative" ref={timelineRef} style={{ minWidth: `${(virtualDuration * zoom / 450) * 100}%` }}>
            <TimeRuler duration={virtualDuration} onSeek={seek} rulerRef={rulerRef} zoom={zoom} />
            <div className="relative">
              {editData.layers.map((layer, index) => (
                <TimelineLayer
                  key={layer.id}
                  layer={layer}
                  layerIndex={index}
                  duration={virtualDuration}
                  selectedClipId={selectedClipId}
                  selectedLayerId={selectedLayerId}
                  selectedEffectId={selectedEffectId}
                  onClipClick={(clipId) => handleClipClick(layer.id, clipId)}
                  onClipDrag={(clipId, newStart, newEnd) => handleClipDrag(layer.id, clipId, newStart, newEnd)}
                  onClipRename={(oldId, newId) => handleClipRename(layer.id, oldId, newId)}
                  onClipResize={(clipId, newStart, newEnd, newTrimStart, newTrimEnd) =>
                    handleClipResize(layer.id, clipId, newStart, newEnd, newTrimStart, newTrimEnd)
                  }
                  onEffectClick={(effectId) => handleEffectClick(layer.id, effectId)}
                  onEffectDoubleClick={(effectId) => handleEffectDoubleClick(layer.id, effectId)}
                  onEffectDrag={(effectId, newStart, newEnd) => handleEffectDrag(layer.id, effectId, newStart, newEnd)}
                  onEffectResize={(effectId, newStart, newEnd) => handleEffectResize(layer.id, effectId, newStart, newEnd)}
                  onAudioUpdate={(clipId, audioProps) => handleAudioUpdate(layer.id, clipId, audioProps)}
                  onLayerClick={(layerId) => selectLayer(layerId)}
                  onLayerDragStart={handleLayerDragStart}
                  onLayerDragOver={handleLayerDragOver}
                  onLayerDrop={handleLayerDrop}
                />
              ))}
              <div className="absolute top-0 bottom-0 left-36 right-0 pointer-events-none">
                {/* Playhead */}
                <Playhead position={playheadPosition} />
                {/* Project duration indicator */}
                <div
                  onMouseDown={handleDurationDragStart}
                  className={`absolute top-0 bottom-0 cursor-ew-resize group pointer-events-auto ${
                    isDraggingDuration
                      ? 'bg-purple-500/20'
                      : 'hover:bg-purple-500/10'
                  }`}
                  style={{
                    left: `${(duration / virtualDuration) * 100}%`,
                    marginLeft: '-5px', // Center the 10px wide area on the line
                    width: '10px',
                  }}
                  title={`Project end: ${duration.toFixed(2)}s (drag to adjust)`}
                >
                  <div
                    className={`absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-0.5 ${
                      isDraggingDuration ? 'bg-purple-400' : 'bg-purple-500/40 group-hover:bg-purple-400'
                    }`}
                  />
                  <div className="absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 w-3 h-8 bg-purple-500/60 rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Effect Properties Modal */}
      {editingEffect && (
        <EffectPropertiesModal
          effect={editingEffect.effect}
          onClose={() => setEditingEffect(null)}
          onSave={handleEffectPropertiesSave}
        />
      )}
    </div>
  );
}
