'use client';

import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import type { EditData, Clip, Transcript, Segment, AudioProperties } from '@/lib/types';
import sampleEditData from '@/lib/sampleEdit.json';
import sampleTranscript from '@/lib/sampleTranscript.json';

interface EditorState {
  editData: EditData;
  selectedClipId: string | null;
  selectedLayerId: string | null;
  transcript: Transcript;
  updateClip: (layerId: string, clipId: string, props: Partial<Clip>) => void;
  renameClip: (layerId: string, oldId: string, newId: string) => void;
  getActiveClip: (time: number) => Clip | null;
  getSegment: (segmentId: string) => Segment | undefined;
  updateSegment: (segmentId: string, props: Partial<Segment>) => void;
  validateSegment: (segment: Segment) => { valid: boolean; message?: string };
  selectClip: (layerId: string | null, clipId: string | null) => void;
  setEditData: (data: EditData) => void;
  setTranscript: (transcript: Transcript) => void;
  updateClipAudio: (layerId: string, clipId: string, audioProps: Partial<AudioProperties>) => void;
  splitClip: (layerId: string, clipId: string, splitTime: number) => { leftClipId: string; rightClipId: string } | null;
  deleteClip: (layerId: string, clipId: string) => void;
}

const EditorContext = createContext<EditorState | undefined>(undefined);

// Migrate legacy clip data to segment-based architecture
function migrateLegacyData(data: EditData): EditData {
  // If already has segments, return as-is
  if (data.segments && data.segments.length > 0) {
    console.log('✅ Using existing segments:', data.segments.map(s => `${s.id} (${s.src} ${s.sourceStart}-${s.sourceEnd})`));
    return data;
  }

  const segments: Segment[] = [];
  const segmentMap = new Map<string, string>(); // key: src+start+end, value: segmentId

  console.log('🔄 Migrating legacy data to segment-based architecture...');

  // Scan all clips and extract unique segments
  data.layers.forEach(layer => {
    layer.clips.forEach(clip => {
      if (clip.src && clip.sourceStart !== undefined && clip.sourceEnd !== undefined) {
        const key = `${clip.src}:${clip.sourceStart}:${clip.sourceEnd}`;

        if (!segmentMap.has(key)) {
          const segmentId = `segment_${segments.length + 1}`;
          const newSegment: Segment = {
            id: segmentId,
            src: clip.src,
            sourceStart: clip.sourceStart,
            sourceEnd: clip.sourceEnd,
          };

          // Basic validation
          if (clip.sourceStart < 0 || clip.sourceEnd <= clip.sourceStart) {
            console.error(`  ❌ Invalid segment range for ${clip.id}: [${clip.sourceStart}s-${clip.sourceEnd}s]`);
          }

          segments.push(newSegment);
          segmentMap.set(key, segmentId);
          console.log(`  📦 Created ${segmentId}: ${clip.src} [${clip.sourceStart}s-${clip.sourceEnd}s]`);
        }

        // Update clip to reference segment
        clip.segmentId = segmentMap.get(key)!;
        console.log(`  🔗 Clip ${clip.id} → ${clip.segmentId}`);
      }
    });
  });

  console.log(`✅ Migration complete: ${segments.length} segments created`);

  return {
    ...data,
    segments,
  };
}

export function EditorProvider({ children }: { children: React.ReactNode }) {
  const [editData, setEditData] = useState<EditData>(() =>
    migrateLegacyData(sampleEditData as unknown as EditData)
  );
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<Transcript>(sampleTranscript as Transcript);

  const updateClip = useCallback((layerId: string, clipId: string, props: Partial<Clip>) => {
    setEditData((prevData) => ({
      ...prevData,
      layers: prevData.layers.map((layer) => {
        if (layer.id !== layerId) return layer;
        return {
          ...layer,
          clips: layer.clips.map((clip) => {
            if (clip.id !== clipId) return clip;
            return { ...clip, ...props };
          }),
        };
      }),
    }));
  }, []);

  const renameClip = useCallback((layerId: string, oldId: string, newId: string) => {
    setEditData((prevData) => ({
      ...prevData,
      layers: prevData.layers.map((layer) => {
        if (layer.id !== layerId) return layer;
        return {
          ...layer,
          clips: layer.clips.map((clip) => {
            if (clip.id !== oldId) return clip;
            return { ...clip, id: newId };
          }),
        };
      }),
    }));

    // Update selected clip if it was the renamed one
    if (selectedClipId === oldId && selectedLayerId === layerId) {
      setSelectedClipId(newId);
    }
  }, [selectedClipId, selectedLayerId]);

  const getActiveClip = useCallback((time: number): Clip | null => {
    const sortedLayers = [...editData.layers].sort((a, b) => b.zIndex - a.zIndex);
    for (const layer of sortedLayers) {
      const activeClip = layer.clips.find(
        (clip) => time >= clip.timelineStart && time < clip.timelineEnd
      );
      if (activeClip) return activeClip;
    }
    return null;
  }, [editData]);

  const selectClip = useCallback((layerId: string | null, clipId: string | null) => {
    setSelectedLayerId(layerId);
    setSelectedClipId(clipId);
  }, []);

  const getSegment = useCallback((segmentId: string): Segment | undefined => {
    return editData.segments?.find(seg => seg.id === segmentId);
  }, [editData.segments]);

  const updateSegment = useCallback((segmentId: string, props: Partial<Segment>) => {
    setEditData((prevData) => ({
      ...prevData,
      segments: prevData.segments?.map((segment) => {
        if (segment.id !== segmentId) return segment;
        return { ...segment, ...props };
      }),
    }));
  }, []);

  const validateSegment = useCallback((segment: Segment): { valid: boolean; message?: string } => {
    // Check basic validity
    if (segment.sourceStart < 0) {
      return { valid: false, message: 'sourceStart cannot be negative' };
    }

    if (segment.sourceEnd <= segment.sourceStart) {
      return { valid: false, message: 'sourceEnd must be greater than sourceStart' };
    }

    // If we have duration info, validate against it
    if (segment.duration !== undefined) {
      if (segment.sourceEnd > segment.duration) {
        return {
          valid: false,
          message: `sourceEnd (${segment.sourceEnd}s) exceeds video duration (${segment.duration}s)`
        };
      }
    }

    return { valid: true };
  }, []);

  const wrappedSetEditData = useCallback((data: EditData) => {
    setEditData(migrateLegacyData(data));
  }, []);

  const updateClipAudio = useCallback((layerId: string, clipId: string, audioProps: Partial<AudioProperties>) => {
    setEditData((prevData) => ({
      ...prevData,
      layers: prevData.layers.map((layer) => {
        if (layer.id !== layerId) return layer;
        return {
          ...layer,
          clips: layer.clips.map((clip) => {
            if (clip.id !== clipId) return clip;
            return {
              ...clip,
              audio: {
                muted: clip.audio?.muted ?? false,
                gain: clip.audio?.gain ?? 1.0,
                fadeIn: clip.audio?.fadeIn ?? 0,
                fadeOut: clip.audio?.fadeOut ?? 0,
                ...audioProps,
              },
            };
          }),
        };
      }),
    }));
  }, []);

  const splitClip = useCallback((layerId: string, clipId: string, splitTime: number): { leftClipId: string; rightClipId: string } | null => {
    let result: { leftClipId: string; rightClipId: string } | null = null;

    setEditData((prevData) => {
      const layer = prevData.layers.find(l => l.id === layerId);
      const clip = layer?.clips.find(c => c.id === clipId);

      if (!clip || !layer) {
        console.error('Clip or layer not found');
        return prevData;
      }

      // Validate split time is within clip bounds
      if (splitTime <= clip.timelineStart || splitTime >= clip.timelineEnd) {
        console.error('Split time must be within clip bounds');
        return prevData;
      }

      // Calculate durations
      const clipDuration = clip.timelineEnd - clip.timelineStart;
      const leftDuration = splitTime - clip.timelineStart;
      const rightDuration = clip.timelineEnd - splitTime;

      // Create new clip IDs
      const leftClipId = `${clip.id}_left`;
      const rightClipId = `${clip.id}_right`;

      // Calculate trim offsets
      const currentTrimStart = clip.trimStart ?? 0;
      const currentTrimEnd = clip.trimEnd ?? (editData.segments?.find(s => s.id === clip.segmentId)?.sourceEnd ?? clipDuration);

      const leftTrimStart = currentTrimStart;
      const leftTrimEnd = currentTrimStart + leftDuration;
      const rightTrimStart = currentTrimStart + leftDuration;
      const rightTrimEnd = currentTrimEnd;

      // Inherit audio properties, clipping fades to new durations
      const parentAudio = clip.audio ?? { muted: false, gain: 1.0, fadeIn: 0, fadeOut: 0 };
      const leftAudio: AudioProperties = {
        ...parentAudio,
        fadeIn: Math.min(parentAudio.fadeIn, leftDuration),
        fadeOut: Math.min(parentAudio.fadeOut, leftDuration),
      };
      const rightAudio: AudioProperties = {
        ...parentAudio,
        fadeIn: Math.min(parentAudio.fadeIn, rightDuration),
        fadeOut: Math.min(parentAudio.fadeOut, rightDuration),
      };

      // Create left and right clips
      const leftClip: Clip = {
        ...clip,
        id: leftClipId,
        timelineEnd: splitTime,
        trimStart: leftTrimStart,
        trimEnd: leftTrimEnd,
        audio: leftAudio,
      };

      const rightClip: Clip = {
        ...clip,
        id: rightClipId,
        timelineStart: splitTime,
        trimStart: rightTrimStart,
        trimEnd: rightTrimEnd,
        audio: rightAudio,
      };

      // Replace the original clip with left and right clips
      const newClips = layer.clips.flatMap(c =>
        c.id === clipId ? [leftClip, rightClip] : [c]
      );

      result = { leftClipId, rightClipId };

      return {
        ...prevData,
        layers: prevData.layers.map(l =>
          l.id === layerId ? { ...l, clips: newClips } : l
        ),
      };
    });

    return result;
  }, [editData.segments]);

  const deleteClip = useCallback((layerId: string, clipId: string) => {
    setEditData((prevData) => ({
      ...prevData,
      layers: prevData.layers.map((layer) => {
        if (layer.id !== layerId) return layer;
        return {
          ...layer,
          clips: layer.clips.filter(clip => clip.id !== clipId),
        };
      }),
    }));

    // Clear selection if deleted clip was selected
    if (selectedClipId === clipId && selectedLayerId === layerId) {
      setSelectedClipId(null);
      setSelectedLayerId(null);
    }
  }, [selectedClipId, selectedLayerId]);

  const value: EditorState = {
    editData,
    selectedClipId,
    selectedLayerId,
    transcript,
    updateClip,
    renameClip,
    getActiveClip,
    getSegment,
    updateSegment,
    validateSegment,
    selectClip,
    setEditData: wrappedSetEditData,
    setTranscript,
    updateClipAudio,
    splitClip,
    deleteClip,
  };

  return <EditorContext.Provider value={value}>{children}</EditorContext.Provider>;
}

export function useEditor() {
  const context = useContext(EditorContext);
  if (context === undefined) {
    throw new Error('useEditor must be used within an EditorProvider');
  }
  return context;
}
