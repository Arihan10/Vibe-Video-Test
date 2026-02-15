'use client';

import type { Layer, AudioProperties } from '@/lib/types';
import TimelineClip from './TimelineClip';
import TimelineEffect from './TimelineEffect';
import { useEditor } from '@/contexts/EditorContext';

interface TimelineLayerProps {
  layer: Layer;
  duration: number;
  selectedClipId: string | null;
  selectedEffectId: string | null;
  onClipClick: (clipId: string) => void;
  onClipDrag: (clipId: string, newStart: number, newEnd: number) => void;
  onClipRename: (oldId: string, newId: string) => void;
  onClipResize: (clipId: string, newStart: number, newEnd: number, newTrimStart: number, newTrimEnd: number) => void;
  onEffectClick: (effectId: string) => void;
  onEffectDoubleClick: (effectId: string) => void;
  onEffectDrag: (effectId: string, newStart: number, newEnd: number) => void;
  onEffectResize: (effectId: string, newStart: number, newEnd: number) => void;
  onAudioUpdate: (clipId: string, audioProps: Partial<AudioProperties>) => void;
}

export default function TimelineLayer({
  layer,
  duration,
  selectedClipId,
  selectedEffectId,
  onClipClick,
  onClipDrag,
  onClipRename,
  onClipResize,
  onEffectClick,
  onEffectDoubleClick,
  onEffectDrag,
  onEffectResize,
  onAudioUpdate,
}: TimelineLayerProps) {
  const { getSegment } = useEditor();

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

  return (
    <div className="flex border-b border-gray-700">
      <div className="w-36 shrink-0 bg-[#1a1a1a] border-r border-gray-700 flex items-center px-3">
        <div className="flex items-center gap-2">
          {getLayerIcon()}
          <span className="text-sm text-gray-300 truncate">{layer.name || layer.id}</span>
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
