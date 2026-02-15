'use client';

import { useState } from 'react';
import type { Layer, AudioProperties } from '@/lib/types';
import TimelineClip from './TimelineClip';
import TimelineEffect from './TimelineEffect';
import { useEditor } from '@/contexts/EditorContext';

interface TimelineLayerProps {
  layer: Layer;
  layerIndex: number;
  duration: number;
  selectedClipId: string | null;
  selectedEffectId: string | null;
  selectedLayerId: string | null;
  onClipClick: (clipId: string) => void;
  onClipDrag: (clipId: string, newStart: number, newEnd: number) => void;
  onClipRename: (oldId: string, newId: string) => void;
  onClipResize: (clipId: string, newStart: number, newEnd: number, newTrimStart: number, newTrimEnd: number) => void;
  onEffectClick: (effectId: string) => void;
  onEffectDoubleClick: (effectId: string) => void;
  onEffectDrag: (effectId: string, newStart: number, newEnd: number) => void;
  onEffectResize: (effectId: string, newStart: number, newEnd: number) => void;
  onAudioUpdate: (clipId: string, audioProps: Partial<AudioProperties>) => void;
  onLayerClick: (layerId: string) => void;
  onLayerDragStart: (layerId: string) => void;
  onLayerDragOver: (layerId: string) => void;
  onLayerDrop: (layerId: string, targetIndex: number) => void;
}

export default function TimelineLayer({
  layer,
  layerIndex,
  duration,
  selectedClipId,
  selectedEffectId,
  selectedLayerId,
  onClipClick,
  onClipDrag,
  onClipRename,
  onClipResize,
  onEffectClick,
  onEffectDoubleClick,
  onEffectDrag,
  onEffectResize,
  onAudioUpdate,
  onLayerClick,
  onLayerDragStart,
  onLayerDragOver,
  onLayerDrop,
}: TimelineLayerProps) {
  const { getSegment } = useEditor();
  const [isDragOver, setIsDragOver] = useState(false);
  const isLayerSelected = selectedLayerId === layer.id;

  // Check if this is an A-roll layer (has audio)
  const isArollLayer = layer.zIndex === 0 || layer.id.includes('main') || layer.id.includes('video-main');

  const getLayerIcon = () => {
    if (layer.type === 'effects') {
      return (
        <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
        </svg>
      );
    }

    if (layer.name?.toLowerCase().includes('video') || layer.id?.toLowerCase().includes('video')) {
      return (
        <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
        </svg>
      );
    }

    return (
      <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15.536a5 5 0 001.414 1.414m2.828-9.9a9 9 0 012.828 2.828" />
      </svg>
    );
  };

  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', layer.id);
    onLayerDragStart(layer.id);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setIsDragOver(true);
    onLayerDragOver(layer.id);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    onLayerDrop(layer.id, layerIndex);
  };

  return (
    <div className="flex border-b border-gray-700">
      <div
        draggable
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`w-36 shrink-0 border-r flex items-center px-3 cursor-move transition-colors ${
          isDragOver
            ? 'bg-blue-500/30 border-blue-400'
            : isLayerSelected
            ? 'bg-blue-600/20 border-blue-500'
            : 'bg-[#1a1a1a] border-gray-700 hover:bg-[#252525]'
        }`}
        onClick={() => onLayerClick(layer.id)}
        title={`Drag to reorder • Click to select ${layer.name || layer.id} layer`}
      >
        <div className="flex flex-col gap-1 flex-1">
          <div className="flex items-center gap-2">
            {getLayerIcon()}
            <span className={`text-sm truncate ${isLayerSelected ? 'text-blue-300 font-semibold' : 'text-gray-300'}`}>
              {layer.name || layer.id}
            </span>
          </div>
          {layer.captionsOnly && (
            <div className="flex items-center gap-1 ml-6">
              <span className="text-[10px] px-1.5 py-0.5 bg-blue-600/20 text-blue-300 rounded border border-blue-600/40">
                Captions Only
              </span>
            </div>
          )}
        </div>
      </div>
      <div className="relative flex-1 h-16 bg-[#2a2a2a]">
        {/* Render clips for video layers */}
        {layer.type === 'video' && layer.clips && layer.clips.map((clip) => {
          const segment = getSegment(clip.segmentId);
          const segmentDuration = segment ? segment.sourceEnd - segment.sourceStart : undefined;
          const thumbnails = segment?.thumbnails;
          const sourcePath = segment?.src ?? clip.src;
          const segmentSourceStart = segment?.sourceStart ?? 0;

          return (
            <TimelineClip
              key={clip.id}
              clip={clip}
              duration={duration}
              isActive={selectedClipId === clip.id}
              onClick={() => onClipClick(clip.id)}
              onDrag={(newStart, newEnd) => onClipDrag(clip.id, newStart, newEnd)}
              onRename={(newId) => onClipRename(clip.id, newId)}
              onResize={(newStart, newEnd, newTrimStart, newTrimEnd) =>
                onClipResize(clip.id, newStart, newEnd, newTrimStart, newTrimEnd)
              }
              otherClips={layer.clips || []}
              segmentDuration={segmentDuration}
              thumbnails={thumbnails}
              segmentSourceStart={segmentSourceStart}
              onAudioUpdate={isArollLayer ? (audioProps) => onAudioUpdate(clip.id, audioProps) : undefined}
              sourcePath={isArollLayer ? sourcePath : undefined}
            />
          );
        })}

        {/* Render effects for effects layers */}
        {layer.type === 'effects' && layer.effects && layer.effects.map((effect) => (
          <TimelineEffect
            key={effect.id}
            effect={effect}
            duration={duration}
            isActive={selectedEffectId === effect.id}
            onClick={() => onEffectClick(effect.id)}
            onDoubleClick={() => onEffectDoubleClick(effect.id)}
            onDrag={(newStart, newEnd) => onEffectDrag(effect.id, newStart, newEnd)}
            onResize={(newStart, newEnd) => onEffectResize(effect.id, newStart, newEnd)}
            otherEffects={layer.effects || []}
          />
        ))}
      </div>
    </div>
  );
}
