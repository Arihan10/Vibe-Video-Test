'use client';

import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import type { EditData, Clip, Transcript, Segment, Layer, Effect, AudioProperties } from '@/lib/types';
import { useEditorStore } from '@/stores/editorStore';
import { generateCaptionsFromTranscript, type CaptionGeneratorOptions } from '@/lib/caption-generator';

interface EditorState {
  editData: EditData;
  selectedClipId: string | null;
  selectedLayerId: string | null;
  selectedEffectId: string | null;
  transcript: Transcript;
  updateClip: (layerId: string, clipId: string, props: Partial<Clip>) => void;
  renameClip: (layerId: string, oldId: string, newId: string) => void;
  getActiveClip: (time: number) => Clip | null;
  getActiveClips: (time: number) => Clip[];
  getActiveEffects: (time: number) => Effect[];
  getSegment: (segmentId: string) => Segment | undefined;
  updateSegment: (segmentId: string, props: Partial<Segment>) => void;
  validateSegment: (segment: Segment) => { valid: boolean; message?: string };
  selectClip: (layerId: string | null, clipId: string | null) => void;
  selectEffect: (layerId: string | null, effectId: string | null) => void;
  selectLayer: (layerId: string | null) => void;
  addLayer: (type: 'video' | 'effects', options?: { captionsOnly?: boolean }) => void;
  reorderLayer: (layerId: string, newIndex: number) => void;
  addEffect: (layerId: string, effect: Effect) => void;
  updateEffect: (layerId: string, effectId: string, props: Partial<Effect>) => void;
  deleteEffect: (layerId: string, effectId: string) => void;
  moveEffect: (fromLayerId: string, toLayerId: string, effectId: string) => void;
  setEditData: (data: EditData) => void;
  setTranscript: (transcript: Transcript) => void;
  autoGenerateCaptions: (layerId: string, options?: CaptionGeneratorOptions) => void;
  updateClipAudio: (layerId: string, clipId: string, audioProps: Partial<AudioProperties>) => void;
  splitClip: (layerId: string, clipId: string, splitTime: number) => { leftClipId: string; rightClipId: string } | null;
  deleteClip: (layerId: string, clipId: string) => void;
}

const EditorContext = createContext<EditorState | undefined>(undefined);

/**
 * Convert Zustand store data (timeline.json format) to EditorContext format (EditData)
 * This allows existing components to continue using EditorContext while reading from timeline.json
 */
function convertZustandToEditData(
  clips: any[],
  segments: any[],
  duration: number
): EditData {
  // Separate clips by layer
  const mainClips = clips.filter(c => c.layer === 'main' || !c.layer);
  const brollClips = clips.filter(c => c.layer === 'broll');

  // Create main video layer
  const mainLayer: Layer = {
    id: 'video-main',
    name: 'Video',
    type: 'video',
    zIndex: 0,
    locked: false,
    visible: true,
    clips: mainClips.map(clip => ({
      id: clip.id,
      src: clip.src,
      sourceStart: clip.sourceStart,
      sourceEnd: clip.sourceEnd,
      timelineStart: clip.timelineStart,
      timelineEnd: clip.timelineEnd,
      segmentId: clip.segmentId,
      transform: { x: 0, y: 0, scale: 1.0, rotation: 0 },
      opacity: 1.0,
      zIndex: clip.zIndex ?? 0,
      layer: clip.layer,
    })),
  };

  // Create b-roll layer if there are b-roll clips
  const layers: Layer[] = [mainLayer];
  if (brollClips.length > 0) {
    const brollLayer: Layer = {
      id: 'video-broll',
      name: 'B-Roll',
      type: 'video',
      zIndex: 1,
      locked: false,
      visible: true,
      clips: brollClips.map(clip => ({
        id: clip.id,
        src: clip.src,
        sourceStart: clip.sourceStart,
        sourceEnd: clip.sourceEnd,
        timelineStart: clip.timelineStart,
        timelineEnd: clip.timelineEnd,
        segmentId: clip.segmentId,
        transform: { x: 0, y: 0, scale: 1.0, rotation: 0 },
        opacity: 1.0,
        zIndex: clip.zIndex ?? 1,
        layer: clip.layer,
      })),
    };
    layers.push(brollLayer);
  }

  // Convert Zustand segments to EditorContext segments
  const convertedSegments: Segment[] = segments.map(seg => ({
    id: seg.id,
    src: seg.sourceVideo,
    sourceStart: seg.sourceStart,
    sourceEnd: seg.sourceEnd,
    type: 'video',
    thumbnails: seg.thumbnails, // Preserve thumbnails!
  }));

  console.log('🔄 EditorContext conversion:', {
    inputSegments: segments.length,
    outputSegments: convertedSegments.length,
    firstSegment: convertedSegments[0],
    inputClips: clips.length,
    mainClips: mainClips.length,
    brollClips: brollClips.length,
    outputLayers: layers.length
  });

  // Log timeline positions of main clips
  console.log('🔄 Main clip timeline positions after conversion:');
  mainClips.forEach((clip, i) => {
    console.log(`  Clip ${i} (${clip.id}): ${clip.timelineStart?.toFixed(2)}s → ${clip.timelineEnd?.toFixed(2)}s`);
  });

  return {
    duration,
    layers,
    segments: convertedSegments,
  };
}

/**
 * Convert Zustand segments with words to Transcript format
 */
function convertZustandToTranscript(segments: any[]): Transcript {
  const allWords = segments.flatMap(seg =>
    seg.words.map((word: any, idx: number) => ({
      id: `${seg.id}-word-${idx}`,
      text: word.text,
      start: word.start,
      end: word.end,
      isSilence: false,
    }))
  );

  return { words: allWords };
}

// Legacy types removed - no longer needed since we use timeline.json now

export function EditorProvider({ children }: { children: React.ReactNode }) {
  // Get data from Zustand store (timeline.json via data-loader)
  const zustandClips = useEditorStore(state => state.clips);
  const zustandSegments = useEditorStore(state => state.segments);
  const zustandDuration = useEditorStore(state => state.duration);
  const zustandUpdateClip = useEditorStore(state => state.updateClip);

  // Convert Zustand data to EditorContext format
  const [editData, setEditData] = useState<EditData>(() =>
    convertZustandToEditData(zustandClips, zustandSegments, zustandDuration)
  );

  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [selectedEffectId, setSelectedEffectId] = useState<string | null>(null);

  const [transcript, setTranscript] = useState<Transcript>(() =>
    convertZustandToTranscript(zustandSegments)
  );

  // Update editData when Zustand store changes
  useEffect(() => {
    console.log('🔄🔄🔄 EditorContext syncing from Zustand store (THIS OVERWRITES LOCAL STATE):', {
      clips: zustandClips.length,
      segments: zustandSegments.length,
      duration: zustandDuration,
      firstClip: zustandClips[0],
    });

    // Convert Zustand data to EditData
    const newEditData = convertZustandToEditData(zustandClips, zustandSegments, zustandDuration);

    // Preserve existing effects layers (they don't come from Zustand)
    setEditData((prevData) => {
      const existingEffectsLayers = prevData.layers.filter(l => l.type === 'effects');

      if (existingEffectsLayers.length > 0) {
        console.log('🔄 Preserving', existingEffectsLayers.length, 'effects layers');
        return {
          ...newEditData,
          layers: [...newEditData.layers, ...existingEffectsLayers],
        };
      }

      console.log('✅ EditorContext updated from Zustand');
      return newEditData;
    });

    setTranscript(convertZustandToTranscript(zustandSegments));
  }, [zustandClips, zustandSegments, zustandDuration]);

  const updateClip = useCallback((layerId: string, clipId: string, props: Partial<Clip>) => {
    console.log('🔄 EditorContext.updateClip called:', { layerId, clipId, props });

    // Update Zustand store if timeline positions changed
    if (props.timelineStart !== undefined || props.timelineEnd !== undefined) {
      console.log('📊 Updating Zustand store for clip:', clipId, {
        timelineStart: props.timelineStart,
        timelineEnd: props.timelineEnd,
      });
      zustandUpdateClip(clipId, {
        timelineStart: props.timelineStart,
        timelineEnd: props.timelineEnd,
      });
    }

    // Also update local state for other properties (transform, opacity, etc.)
    setEditData((prevData) => ({
      ...prevData,
      layers: prevData.layers.map((layer) => {
        if (layer.id !== layerId || !layer.clips) return layer;
        return {
          ...layer,
          clips: layer.clips.map((clip) => {
            if (clip.id !== clipId) return clip;
            return { ...clip, ...props };
          }),
        };
      }),
    }));
  }, [zustandUpdateClip]);

  const renameClip = useCallback((layerId: string, oldId: string, newId: string) => {
    setEditData((prevData) => ({
      ...prevData,
      layers: prevData.layers.map((layer) => {
        if (layer.id !== layerId || !layer.clips) return layer;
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
    const sortedLayers = [...editData.layers]
      .filter(l => l.type === 'video' && l.clips)
      .sort((a, b) => b.zIndex - a.zIndex);
    for (const layer of sortedLayers) {
      const activeClip = layer.clips?.find(
        (clip) => time >= clip.timelineStart && time < clip.timelineEnd
      );
      if (activeClip) return activeClip;
    }
    return null;
  }, [editData]);

  // Get all active clips at a given time, sorted by zIndex (lowest first for rendering order)
  const getActiveClips = useCallback((time: number): Clip[] => {
    const activeClips: Clip[] = [];

    editData.layers
      .filter(l => l.type === 'video' && l.clips)
      .forEach(layer => {
        const activeClip = layer.clips?.find(
          (clip) => time >= clip.timelineStart && time < clip.timelineEnd
        );
        if (activeClip) {
          activeClips.push(activeClip);
        }
      });

    // Sort by zIndex (lowest first - render bottom to top)
    return activeClips.sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
  }, [editData]);

  const getActiveEffects = useCallback((time: number): Effect[] => {
    const activeEffects: Effect[] = [];

    editData.layers
      .filter(l => l.type === 'effects' && l.effects)
      .forEach(layer => {
        layer.effects?.forEach(effect => {
          if (time >= effect.timelineStart && time < effect.timelineEnd) {
            activeEffects.push(effect);
          }
        });
      });

    return activeEffects;
  }, [editData]);

  const selectClip = useCallback((layerId: string | null, clipId: string | null) => {
    setSelectedLayerId(layerId);
    setSelectedClipId(clipId);
    setSelectedEffectId(null);
  }, []);

  const selectEffect = useCallback((layerId: string | null, effectId: string | null) => {
    setSelectedLayerId(layerId);
    setSelectedEffectId(effectId);
    setSelectedClipId(null);
  }, []);

  const selectLayer = useCallback((layerId: string | null) => {
    setSelectedLayerId(layerId);
    setSelectedClipId(null);
    setSelectedEffectId(null);
  }, []);

  const reorderLayer = useCallback((layerId: string, newIndex: number) => {
    setEditData((prevData) => {
      const layers = [...prevData.layers];
      const currentIndex = layers.findIndex(l => l.id === layerId);

      if (currentIndex === -1 || currentIndex === newIndex) {
        return prevData;
      }

      // Remove layer from current position
      const [movedLayer] = layers.splice(currentIndex, 1);

      // Insert at new position
      layers.splice(newIndex, 0, movedLayer);

      // Update zIndex for all layers based on their new positions
      const updatedLayers = layers.map((layer, index) => ({
        ...layer,
        zIndex: layers.length - index, // Higher index = higher zIndex
      }));

      console.log('🔄 Reordered layer', layerId, 'from index', currentIndex, 'to', newIndex);

      return {
        ...prevData,
        layers: updatedLayers,
      };
    });
  }, []);

  const addLayer = useCallback((type: 'video' | 'effects', options?: { captionsOnly?: boolean }) => {
    setEditData((prevData) => {
      const maxZIndex = Math.max(...prevData.layers.map(l => l.zIndex), 0);
      const layerCount = prevData.layers.filter(l => l.type === type).length;
      const isCaptionsOnly = options?.captionsOnly ?? false;

      const newLayer: Layer = {
        id: `${type}_${layerCount + 1}`,
        name: isCaptionsOnly ? 'Captions' : (type === 'effects' ? `Effects ${layerCount + 1}` : `Video ${layerCount + 1}`),
        type,
        zIndex: maxZIndex + 1,
        clips: type === 'video' ? [] : undefined,
        effects: type === 'effects' ? [] : undefined,
        locked: false,
        visible: true,
        captionsOnly: isCaptionsOnly,
      };

      return {
        ...prevData,
        layers: [...prevData.layers, newLayer],
      };
    });
  }, []);

  const addEffect = useCallback((layerId: string, effect: Effect) => {
    setEditData((prevData) => {
      const targetLayer = prevData.layers.find(l => l.id === layerId);

      // Prevent non-caption effects from being added to caption-only layers
      if (targetLayer?.captionsOnly && effect.type !== 'caption') {
        console.warn(`⚠️ Cannot add ${effect.type} effect to captions-only layer. Only caption effects are allowed.`);
        return prevData;
      }

      return {
        ...prevData,
        layers: prevData.layers.map((layer) => {
          if (layer.id !== layerId || layer.type !== 'effects') return layer;
          return {
            ...layer,
            effects: [...(layer.effects || []), effect],
          };
        }),
      };
    });
  }, []);

  const updateEffect = useCallback((layerId: string, effectId: string, props: Partial<Effect>) => {
    setEditData((prevData) => ({
      ...prevData,
      layers: prevData.layers.map((layer) => {
        if (layer.id !== layerId || layer.type !== 'effects') return layer;
        return {
          ...layer,
          effects: layer.effects?.map((effect) => {
            if (effect.id !== effectId) return effect;
            return { ...effect, ...props };
          }),
        };
      }),
    }));
  }, []);

  const deleteEffect = useCallback((layerId: string, effectId: string) => {
    setEditData((prevData) => ({
      ...prevData,
      layers: prevData.layers.map((layer) => {
        if (layer.id !== layerId || layer.type !== 'effects') return layer;
        return {
          ...layer,
          effects: layer.effects?.filter((effect) => effect.id !== effectId),
        };
      }),
    }));
  }, []);

  const moveEffect = useCallback((fromLayerId: string, toLayerId: string, effectId: string) => {
    setEditData((prevData) => {
      let effectToMove: Effect | undefined;

      // Find and remove the effect from the source layer
      const layersAfterRemove = prevData.layers.map((layer) => {
        if (layer.id === fromLayerId && layer.type === 'effects') {
          effectToMove = layer.effects?.find(e => e.id === effectId);
          return {
            ...layer,
            effects: layer.effects?.filter((effect) => effect.id !== effectId),
          };
        }
        return layer;
      });

      if (!effectToMove) return prevData;

      // Add the effect to the destination layer
      const layersAfterAdd = layersAfterRemove.map((layer) => {
        if (layer.id === toLayerId && layer.type === 'effects') {
          return {
            ...layer,
            effects: [...(layer.effects || []), effectToMove!],
          };
        }
        return layer;
      });

      return {
        ...prevData,
        layers: layersAfterAdd,
      };
    });

    // Update selection
    if (selectedEffectId === effectId && selectedLayerId === fromLayerId) {
      setSelectedLayerId(toLayerId);
    }
  }, [selectedEffectId, selectedLayerId]);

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
    setEditData(data);
  }, []);

  const autoGenerateCaptions = useCallback((layerId: string, options?: CaptionGeneratorOptions) => {
    console.log('🎬 autoGenerateCaptions called for layer:', layerId);
    console.log('📝 Transcript has', transcript.words.length, 'words');

    // Verify layer exists
    setEditData((prevData) => {
      const targetLayer = prevData.layers.find(l => l.id === layerId);
      if (!targetLayer) {
        console.error('❌ Layer not found:', layerId);
        console.log('Available layers:', prevData.layers.map(l => ({ id: l.id, type: l.type, captionsOnly: l.captionsOnly })));
        return prevData;
      }

      console.log('✅ Found target layer:', targetLayer.id, 'captionsOnly:', targetLayer.captionsOnly);

      // Generate caption effects from transcript
      const captionEffects = generateCaptionsFromTranscript(transcript, layerId, options);
      console.log('📊 Generated', captionEffects.length, 'caption effects');

      if (captionEffects.length === 0) {
        console.warn('⚠️ No captions generated - transcript might be empty');
        return prevData;
      }

      // Add all caption effects to the specified layer
      const newData = {
        ...prevData,
        layers: prevData.layers.map((layer) => {
          if (layer.id !== layerId || layer.type !== 'effects') return layer;
          const updatedLayer = {
            ...layer,
            effects: [...(layer.effects || []), ...captionEffects],
          };
          console.log('✅ Updated layer', layer.id, 'with', captionEffects.length, 'captions. Total effects:', updatedLayer.effects?.length);
          return updatedLayer;
        }),
      };

      return newData;
    });

    console.log(`✅ autoGenerateCaptions complete`);
  }, [transcript]);

  const updateClipAudio = useCallback((layerId: string, clipId: string, audioProps: Partial<AudioProperties>) => {
    setEditData((prevData) => ({
      ...prevData,
      layers: prevData.layers.map((layer) => {
        if (layer.id !== layerId || !layer.clips) return layer;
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
      const clip = layer?.clips?.find(c => c.id === clipId);

      if (!clip || !layer || !layer.clips) {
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
        if (layer.id !== layerId || !layer.clips) return layer;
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
    selectedEffectId,
    transcript,
    updateClip,
    renameClip,
    getActiveClip,
    getActiveClips,
    getActiveEffects,
    getSegment,
    updateSegment,
    validateSegment,
    selectClip,
    selectEffect,
    selectLayer,
    addLayer,
    reorderLayer,
    addEffect,
    updateEffect,
    deleteEffect,
    moveEffect,
    setEditData: wrappedSetEditData,
    setTranscript,
    autoGenerateCaptions,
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
