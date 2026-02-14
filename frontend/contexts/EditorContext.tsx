'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';
import type { EditData, Clip, Transcript } from '@/lib/types';
import sampleEditData from '@/lib/sampleEdit.json';
import sampleTranscript from '@/lib/sampleTranscript.json';

interface EditorState {
  editData: EditData;
  selectedClipId: string | null;
  selectedLayerId: string | null;
  transcript: Transcript;
  updateClip: (layerId: string, clipId: string, props: Partial<Clip>) => void;
  getActiveClip: (time: number) => Clip | null;
  selectClip: (layerId: string | null, clipId: string | null) => void;
  setEditData: (data: EditData) => void;
  setTranscript: (transcript: Transcript) => void;
}

const EditorContext = createContext<EditorState | undefined>(undefined);

export function EditorProvider({ children }: { children: React.ReactNode }) {
  const [editData, setEditData] = useState<EditData>(sampleEditData as EditData);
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

  const value: EditorState = {
    editData,
    selectedClipId,
    selectedLayerId,
    transcript,
    updateClip,
    getActiveClip,
    selectClip,
    setEditData,
    setTranscript,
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
