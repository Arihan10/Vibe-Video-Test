'use client';

import React, { useRef, useState } from 'react';
import { usePlayer } from '@/contexts/PlayerContext';
import { useEditor } from '@/contexts/EditorContext';
import TimelineHeader from './TimelineHeader';
import TimeRuler from './TimeRuler';
import TimelineLayer from './TimelineLayer';
import Playhead from './Playhead';

export default function Timeline() {
  const { currentTime, duration, seek } = usePlayer();
  const { editData, selectedClipId, selectClip, updateClip } = useEditor();
  const timelineRef = useRef<HTMLDivElement>(null);
  const [timelineHeight, setTimelineHeight] = useState(240); // Default 240px
  const [isResizing, setIsResizing] = useState(false);

  const handleClipClick = (layerId: string, clipId: string) => {
    selectClip(layerId, clipId);
  };

  const handleClipDrag = (layerId: string, clipId: string, newStart: number, newEnd: number) => {
    updateClip(layerId, clipId, {
      timelineStart: newStart,
      timelineEnd: newEnd,
    });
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

  const playheadPosition = (currentTime / duration) * 100;

  return (
    <div className="bg-[#0f0f0f] border-t border-gray-800 flex-shrink-0" style={{ height: `${timelineHeight}px` }}>
      {/* Resize handle */}
      <div
        onMouseDown={handleResizeStart}
        className={`h-1 w-full cursor-ns-resize hover:bg-blue-500 transition-colors ${isResizing ? 'bg-blue-500' : 'bg-gray-900'}`}
      />
      <div className="flex flex-col h-full overflow-hidden">
        <TimelineHeader />
        <div className="flex-1 overflow-y-auto overflow-x-hidden">
          <div className="relative" ref={timelineRef}>
            <TimeRuler duration={duration} onSeek={seek} />
            <div className="relative">
              {editData.layers.map((layer) => (
                <TimelineLayer
                  key={layer.id}
                  layer={layer}
                  duration={duration}
                  currentTime={currentTime}
                  selectedClipId={selectedClipId}
                  onClipClick={(clipId) => handleClipClick(layer.id, clipId)}
                  onClipDrag={(clipId, newStart, newEnd) => handleClipDrag(layer.id, clipId, newStart, newEnd)}
                />
              ))}
              <div className="absolute top-0 bottom-0 left-24 right-0 pointer-events-none">
                <Playhead position={playheadPosition} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
