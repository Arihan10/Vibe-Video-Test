'use client';

import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import type { EditData, Segment, Clip, Word } from '@/lib/types';
import sampleEditData from '@/lib/sampleEdit.json';
import transcriptData from '@/lib/mockTranscript2.json';

// Initialize unified data by merging clips and transcript
function initializeUnifiedData(): EditData {
  const baseEditData = sampleEditData as any;

  // Convert transcript data to segments
  const segments: Segment[] = [];

  transcriptData.segments.forEach((segment, index) => {
    const segmentId = `segment-${index + 1}`;
    const clipId = `clip${index + 1}`; // Match with existing clips

    // Find words that belong to this segment
    const segmentWords = transcriptData.words.filter(
      (word) => word.start >= segment.start && word.end <= segment.end
    );

    segments.push({
      id: segmentId,
      type: 'video',
      text: segment.text,
      words: segmentWords.map((word) => ({
        text: word.text,
        start: word.start / 1000, // Convert ms to seconds
        end: word.end / 1000,
        confidence: word.confidence,
        speaker: word.speaker,
      })),
      startTime: segment.start / 1000, // Convert ms to seconds
      endTime: segment.end / 1000,
      sourceVideo: 'main.mp4',
      clipId: clipId,
    });
  });

  // Add segmentId references to clips
  const enhancedLayers = baseEditData.layers.map((layer: any) => ({
    ...layer,
    clips: layer.clips.map((clip: any, index: number) => ({
      ...clip,
      segmentId: `segment-${index + 1}`, // Establish bidirectional reference
    })),
  }));

  return {
    fps: baseEditData.fps || 30,
    duration: Math.max(baseEditData.duration, segments[segments.length - 1]?.endTime || 0),
    size: baseEditData.size,
    layers: enhancedLayers,
    transcript: {
      id: transcriptData.transcript_id,
      language: transcriptData.language_code,
      segments: segments,
    },
  };
}

interface UnifiedEditorContextValue {
  // State
  editData: EditData;

  // Selection state
  selectedClipId: string | null;
  selectedLayerId: string | null;
  selectClip: (layerId: string | null, clipId: string | null) => void;

  // Segment queries
  segments: Segment[];
  getSegment: (id: string) => Segment | undefined;

  // Clip queries
  getClip: (clipId: string) => { clip: Clip; layerId: string } | undefined;
  getActiveClip: (time: number) => Clip | null;

  // Word operations (affect both segment and clip)
  deleteWord: (segmentId: string, wordIndex: number) => void;
  deleteWordRange: (segmentId: string, startIdx: number, endIdx: number) => void;
  deleteMultipleWords: (words: Array<{ segmentId: string; wordIndex: number }>) => void;
  moveWord: (fromSegId: string, fromIdx: number, toSegId: string, toIdx: number) => void;

  // Segment operations
  updateSegment: (id: string, updates: Partial<Segment>) => void;
  reorderSegments: (fromIndex: number, toIndex: number) => void;

  // Clip operations (affect linked segment)
  updateClip: (layerId: string, clipId: string, updates: Partial<Clip>) => void;
  splitClipAtTime: (clipId: string, timelineTime: number) => void;

  // Timeline management
  shiftTimelineLeft: (fromTime: number, duration: number) => void;

  // Direct state update (for advanced use)
  setEditData: (data: EditData | ((prev: EditData) => EditData)) => void;
}

const UnifiedEditorContext = createContext<UnifiedEditorContextValue | undefined>(undefined);

export function UnifiedEditorProvider({ children }: { children: React.ReactNode }) {
  const [editData, setEditData] = useState<EditData>(() => initializeUnifiedData());
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);

  // Selection
  const selectClip = useCallback((layerId: string | null, clipId: string | null) => {
    setSelectedLayerId(layerId);
    setSelectedClipId(clipId);
  }, []);

  // Queries
  const segments = editData.transcript.segments;

  const getSegment = useCallback((id: string) => {
    return editData.transcript.segments.find(s => s.id === id);
  }, [editData.transcript.segments]);

  const getClip = useCallback((clipId: string) => {
    for (const layer of editData.layers) {
      const clip = layer.clips.find(c => c.id === clipId);
      if (clip) return { clip, layerId: layer.id };
    }
    return undefined;
  }, [editData.layers]);

  const getActiveClip = useCallback((time: number): Clip | null => {
    const sortedLayers = [...editData.layers].sort((a, b) => b.zIndex - a.zIndex);
    for (const layer of sortedLayers) {
      const activeClip = layer.clips.find(
        (clip) => time >= clip.timelineStart && time < clip.timelineEnd
      );
      if (activeClip) return activeClip;
    }
    return null;
  }, [editData.layers]);

  // Helper: Find clip in editData structure
  const findClip = useCallback((data: EditData, clipId: string) => {
    for (const layer of data.layers) {
      const clip = layer.clips.find(c => c.id === clipId);
      if (clip) return { clip, layerId: layer.id };
    }
    return undefined;
  }, []);

  // Helper: Shift timeline left
  const shiftTimelineLeft = useCallback((fromTime: number, duration: number) => {
    setEditData(prev => ({
      ...prev,
      duration: prev.duration - duration,
      transcript: {
        ...prev.transcript,
        segments: prev.transcript.segments.map(s =>
          s.startTime >= fromTime ? {
            ...s,
            startTime: s.startTime - duration,
            endTime: s.endTime - duration,
            words: s.words.map(w => ({
              ...w,
              start: w.start - duration,
              end: w.end - duration
            }))
          } : s
        )
      },
      layers: prev.layers.map(layer => ({
        ...layer,
        clips: layer.clips.map(c =>
          c.timelineStart >= fromTime ? {
            ...c,
            timelineStart: c.timelineStart - duration,
            timelineEnd: c.timelineEnd - duration
          } : c
        )
      }))
    }));
  }, []);

  // Helper: Generate unique segment/clip ID
  const generateId = useCallback((prefix: string, existingIds: string[]) => {
    let maxNum = 0;
    existingIds.forEach(id => {
      const match = id.match(new RegExp(`${prefix}-(\\d+)`));
      if (match) {
        maxNum = Math.max(maxNum, parseInt(match[1]));
      }
    });
    return `${prefix}-${maxNum + 1}`;
  }, []);

  // Delete word operation
  const deleteWord = useCallback((segmentId: string, wordIndex: number) => {
    setEditData(prev => {
      const segment = prev.transcript.segments.find(s => s.id === segmentId);
      if (!segment) return prev;

      const word = segment.words[wordIndex];
      if (!word) return prev;

      const leftWords = segment.words.slice(0, wordIndex);
      const rightWords = segment.words.slice(wordIndex + 1);
      const timeRemoved = word.end - word.start;

      // Find the segment's clip
      const clipData = findClip(prev, segment.clipId);
      if (!clipData) return prev;

      const existingSegmentIds = prev.transcript.segments.map(s => s.id);
      const existingClipIds = prev.layers.flatMap(l => l.clips.map(c => c.id));

      // Case 1: No words left - delete entire segment and clip
      if (leftWords.length === 0 && rightWords.length === 0) {
        const totalTimeRemoved = segment.endTime - segment.startTime;

        return {
          ...prev,
          duration: prev.duration - totalTimeRemoved,
          transcript: {
            ...prev.transcript,
            segments: prev.transcript.segments
              .filter(s => s.id !== segmentId)
              .map(s => s.startTime > segment.startTime ? {
                ...s,
                startTime: s.startTime - totalTimeRemoved,
                endTime: s.endTime - totalTimeRemoved,
                words: s.words.map(w => ({
                  ...w,
                  start: w.start - totalTimeRemoved,
                  end: w.end - totalTimeRemoved
                }))
              } : s)
          },
          layers: prev.layers.map(layer => ({
            ...layer,
            clips: layer.clips
              .filter(c => c.id !== segment.clipId)
              .map(c => c.timelineStart > segment.startTime ? {
                ...c,
                timelineStart: c.timelineStart - totalTimeRemoved,
                timelineEnd: c.timelineEnd - totalTimeRemoved
              } : c)
          }))
        };
      }

      // Case 2: Only left words remain - update existing segment/clip
      if (rightWords.length === 0) {
        const newSegment: Segment = {
          ...segment,
          words: leftWords,
          text: leftWords.map(w => w.text).join(' '),
          startTime: leftWords[0].start,
          endTime: leftWords[leftWords.length - 1].end
        };

        const newClip: Clip = {
          ...clipData.clip,
          timelineStart: newSegment.startTime,
          timelineEnd: newSegment.endTime,
          sourceEnd: clipData.clip.sourceStart + (newSegment.endTime - newSegment.startTime)
        };

        return {
          ...prev,
          duration: prev.duration - timeRemoved,
          transcript: {
            ...prev.transcript,
            segments: prev.transcript.segments.map(s => {
              if (s.id === segmentId) return newSegment;
              if (s.startTime > segment.endTime) {
                return {
                  ...s,
                  startTime: s.startTime - timeRemoved,
                  endTime: s.endTime - timeRemoved,
                  words: s.words.map(w => ({
                    ...w,
                    start: w.start - timeRemoved,
                    end: w.end - timeRemoved
                  }))
                };
              }
              return s;
            })
          },
          layers: prev.layers.map(layer => ({
            ...layer,
            clips: layer.clips.map(c => {
              if (c.id === segment.clipId) return newClip;
              if (c.timelineStart > segment.endTime) {
                return {
                  ...c,
                  timelineStart: c.timelineStart - timeRemoved,
                  timelineEnd: c.timelineEnd - timeRemoved
                };
              }
              return c;
            })
          }))
        };
      }

      // Case 3: Only right words remain - update existing segment/clip
      if (leftWords.length === 0) {
        const newSegment: Segment = {
          ...segment,
          words: rightWords,
          text: rightWords.map(w => w.text).join(' '),
          startTime: rightWords[0].start,
          endTime: rightWords[rightWords.length - 1].end
        };

        const newClip: Clip = {
          ...clipData.clip,
          sourceStart: clipData.clip.sourceStart + (rightWords[0].start - segment.startTime),
          sourceEnd: clipData.clip.sourceStart + (newSegment.endTime - segment.startTime),
          timelineStart: newSegment.startTime,
          timelineEnd: newSegment.endTime
        };

        return {
          ...prev,
          duration: prev.duration - timeRemoved,
          transcript: {
            ...prev.transcript,
            segments: prev.transcript.segments.map(s => {
              if (s.id === segmentId) return newSegment;
              if (s.startTime > segment.endTime) {
                return {
                  ...s,
                  startTime: s.startTime - timeRemoved,
                  endTime: s.endTime - timeRemoved,
                  words: s.words.map(w => ({
                    ...w,
                    start: w.start - timeRemoved,
                    end: w.end - timeRemoved
                  }))
                };
              }
              return s;
            })
          },
          layers: prev.layers.map(layer => ({
            ...layer,
            clips: layer.clips.map(c => {
              if (c.id === segment.clipId) return newClip;
              if (c.timelineStart > segment.endTime) {
                return {
                  ...c,
                  timelineStart: c.timelineStart - timeRemoved,
                  timelineEnd: c.timelineEnd - timeRemoved
                };
              }
              return c;
            })
          }))
        };
      }

      // Case 4: Both left and right words exist - split into two segments/clips
      const leftSegmentId = segment.id; // Keep original ID for left
      const rightSegmentId = generateId('segment', existingSegmentIds);
      const rightClipId = generateId('clip', existingClipIds);

      const leftSegment: Segment = {
        ...segment,
        id: leftSegmentId,
        words: leftWords,
        text: leftWords.map(w => w.text).join(' '),
        startTime: leftWords[0].start,
        endTime: leftWords[leftWords.length - 1].end,
        clipId: segment.clipId
      };

      const rightSegment: Segment = {
        ...segment,
        id: rightSegmentId,
        words: rightWords,
        text: rightWords.map(w => w.text).join(' '),
        startTime: rightWords[0].start,
        endTime: rightWords[rightWords.length - 1].end,
        clipId: rightClipId
      };

      const leftClip: Clip = {
        ...clipData.clip,
        timelineStart: leftSegment.startTime,
        timelineEnd: leftSegment.endTime,
        sourceEnd: clipData.clip.sourceStart + (leftSegment.endTime - leftSegment.startTime),
        segmentId: leftSegmentId
      };

      const rightClip: Clip = {
        ...clipData.clip,
        id: rightClipId,
        sourceStart: clipData.clip.sourceStart + (rightWords[0].start - segment.startTime),
        sourceEnd: clipData.clip.sourceStart + (rightSegment.endTime - segment.startTime),
        timelineStart: rightSegment.startTime,
        timelineEnd: rightSegment.endTime,
        segmentId: rightSegmentId
      };

      // Insert right segment after left segment
      const segmentIndex = prev.transcript.segments.findIndex(s => s.id === segmentId);
      const newSegments = [...prev.transcript.segments];
      newSegments.splice(segmentIndex, 1, leftSegment, rightSegment);

      // Shift all segments after the deleted word
      const adjustedSegments = newSegments.map(s => {
        if (s.startTime > segment.endTime) {
          return {
            ...s,
            startTime: s.startTime - timeRemoved,
            endTime: s.endTime - timeRemoved,
            words: s.words.map(w => ({
              ...w,
              start: w.start - timeRemoved,
              end: w.end - timeRemoved
            }))
          };
        }
        return s;
      });

      return {
        ...prev,
        duration: prev.duration - timeRemoved,
        transcript: {
          ...prev.transcript,
          segments: adjustedSegments
        },
        layers: prev.layers.map(layer => ({
          ...layer,
          clips: layer.clips.flatMap(c => {
            if (c.id === segment.clipId) {
              return [leftClip, rightClip];
            }
            if (c.timelineStart > segment.endTime) {
              return [{
                ...c,
                timelineStart: c.timelineStart - timeRemoved,
                timelineEnd: c.timelineEnd - timeRemoved
              }];
            }
            return [c];
          })
        }))
      };
    });
  }, [findClip, generateId]);

  // Delete word range
  const deleteWordRange = useCallback((segmentId: string, startIdx: number, endIdx: number) => {
    // Delete from end to start to maintain indices
    for (let i = endIdx; i >= startIdx; i--) {
      deleteWord(segmentId, i);
    }
  }, [deleteWord]);

  // Delete multiple words (batch operation to avoid race conditions)
  const deleteMultipleWords = useCallback((words: Array<{ segmentId: string; wordIndex: number }>) => {
    if (words.length === 0) return;

    setEditData(prev => {
      // Group words by segment
      const wordsBySegment = new Map<string, Set<number>>();
      for (const { segmentId, wordIndex } of words) {
        if (!wordsBySegment.has(segmentId)) {
          wordsBySegment.set(segmentId, new Set());
        }
        wordsBySegment.get(segmentId)!.add(wordIndex);
      }

      let newData = { ...prev };

      // Process each segment
      for (const [segmentId, wordIndices] of wordsBySegment.entries()) {
        const sortedIndices = Array.from(wordIndices).sort((a, b) => b - a);

        // Apply deletions sequentially using functional updates
        for (const wordIndex of sortedIndices) {
          const segment = newData.transcript.segments.find(s => s.id === segmentId);
          if (!segment || wordIndex >= segment.words.length) continue;

          const word = segment.words[wordIndex];
          const leftWords = segment.words.slice(0, wordIndex);
          const rightWords = segment.words.slice(wordIndex + 1);
          const timeRemoved = word.end - word.start;

          const clipData = findClip(newData, segment.clipId);
          if (!clipData) continue;

          // Delete entire segment if no words left
          if (leftWords.length === 0 && rightWords.length === 0) {
            const totalTimeRemoved = segment.endTime - segment.startTime;

            newData = {
              ...newData,
              duration: newData.duration - totalTimeRemoved,
              transcript: {
                ...newData.transcript,
                segments: newData.transcript.segments
                  .filter(s => s.id !== segmentId)
                  .map(s => s.startTime > segment.startTime ? {
                    ...s,
                    startTime: s.startTime - totalTimeRemoved,
                    endTime: s.endTime - totalTimeRemoved,
                    words: s.words.map(w => ({
                      ...w,
                      start: w.start - totalTimeRemoved,
                      end: w.end - totalTimeRemoved
                    }))
                  } : s)
              },
              layers: newData.layers.map(layer => ({
                ...layer,
                clips: layer.clips
                  .filter(c => c.id !== segment.clipId)
                  .map(c => c.timelineStart > segment.startTime ? {
                    ...c,
                    timelineStart: c.timelineStart - totalTimeRemoved,
                    timelineEnd: c.timelineEnd - totalTimeRemoved
                  } : c)
              }))
            };
            continue;
          }

          // Update segment with remaining words
          const remainingWords = [...leftWords, ...rightWords];
          const newSegment: Segment = {
            ...segment,
            words: remainingWords,
            text: remainingWords.map(w => w.text).join(' '),
            startTime: remainingWords[0].start,
            endTime: remainingWords[remainingWords.length - 1].end
          };

          const newClip: Clip = {
            ...clipData.clip,
            timelineStart: newSegment.startTime,
            timelineEnd: newSegment.endTime,
            sourceEnd: clipData.clip.sourceStart + (newSegment.endTime - newSegment.startTime)
          };

          newData = {
            ...newData,
            duration: newData.duration - timeRemoved,
            transcript: {
              ...newData.transcript,
              segments: newData.transcript.segments.map(s => {
                if (s.id === segmentId) return newSegment;
                if (s.startTime > segment.endTime) {
                  return {
                    ...s,
                    startTime: s.startTime - timeRemoved,
                    endTime: s.endTime - timeRemoved,
                    words: s.words.map(w => ({
                      ...w,
                      start: w.start - timeRemoved,
                      end: w.end - timeRemoved
                    }))
                  };
                }
                return s;
              })
            },
            layers: newData.layers.map(layer => ({
              ...layer,
              clips: layer.clips.map(c => {
                if (c.id === segment.clipId) return newClip;
                if (c.timelineStart > segment.endTime) {
                  return {
                    ...c,
                    timelineStart: c.timelineStart - timeRemoved,
                    timelineEnd: c.timelineEnd - timeRemoved
                  };
                }
                return c;
              })
            }))
          };
        }
      }

      return newData;
    });
  }, [findClip]);

  // Move word operation
  const moveWord = useCallback((
    fromSegmentId: string,
    fromWordIndex: number,
    toSegmentId: string,
    toWordIndex: number
  ) => {
    setEditData(prev => {
      const fromSegment = prev.transcript.segments.find(s => s.id === fromSegmentId);
      const toSegment = prev.transcript.segments.find(s => s.id === toSegmentId);

      if (!fromSegment || !toSegment) return prev;

      const word = fromSegment.words[fromWordIndex];
      if (!word) return prev;

      const existingSegmentIds = prev.transcript.segments.map(s => s.id);
      const existingClipIds = prev.layers.flatMap(l => l.clips.map(c => c.id));

      // Same segment - just reorder words (no clip changes needed)
      if (fromSegmentId === toSegmentId) {
        const newWords = [...fromSegment.words];
        newWords.splice(fromWordIndex, 1);
        newWords.splice(toWordIndex, 0, word);

        const newSegment: Segment = {
          ...fromSegment,
          words: newWords,
          text: newWords.map(w => w.text).join(' ')
        };

        return {
          ...prev,
          transcript: {
            ...prev.transcript,
            segments: prev.transcript.segments.map(s =>
              s.id === fromSegmentId ? newSegment : s
            )
          }
        };
      }

      // Different segments - need to split both source and destination
      const fromBeforeWords = fromSegment.words.slice(0, fromWordIndex);
      const fromAfterWords = fromSegment.words.slice(fromWordIndex + 1);

      const toBeforeWords = toSegment.words.slice(0, toWordIndex);
      const toAfterWords = toSegment.words.slice(toWordIndex);

      const newSegments: Segment[] = [];
      const newClips: { clip: Clip; layerId: string }[] = [];

      const fromClipData = findClip(prev, fromSegment.clipId);
      const toClipData = findClip(prev, toSegment.clipId);
      if (!fromClipData || !toClipData) return prev;

      let segmentIdCounter = Math.max(...existingSegmentIds.map(id => {
        const match = id.match(/segment-(\d+)/);
        return match ? parseInt(match[1]) : 0;
      }));

      let clipIdCounter = Math.max(...existingClipIds.map(id => {
        const match = id.match(/clip(\d+)/);
        return match ? parseInt(match[1]) : 0;
      }));

      // Process source segment splits
      if (fromBeforeWords.length > 0) {
        segmentIdCounter++;
        clipIdCounter++;
        const segId = `segment-${segmentIdCounter}`;
        const clipId = `clip${clipIdCounter}`;

        newSegments.push({
          ...fromSegment,
          id: segId,
          words: fromBeforeWords,
          text: fromBeforeWords.map(w => w.text).join(' '),
          startTime: fromBeforeWords[0].start,
          endTime: fromBeforeWords[fromBeforeWords.length - 1].end,
          clipId: clipId
        });

        newClips.push({
          clip: {
            ...fromClipData.clip,
            id: clipId,
            timelineStart: fromBeforeWords[0].start,
            timelineEnd: fromBeforeWords[fromBeforeWords.length - 1].end,
            sourceEnd: fromClipData.clip.sourceStart + (fromBeforeWords[fromBeforeWords.length - 1].end - fromBeforeWords[0].start),
            segmentId: segId
          },
          layerId: fromClipData.layerId
        });
      }

      if (fromAfterWords.length > 0) {
        segmentIdCounter++;
        clipIdCounter++;
        const segId = `segment-${segmentIdCounter}`;
        const clipId = `clip${clipIdCounter}`;

        newSegments.push({
          ...fromSegment,
          id: segId,
          words: fromAfterWords,
          text: fromAfterWords.map(w => w.text).join(' '),
          startTime: fromAfterWords[0].start,
          endTime: fromAfterWords[fromAfterWords.length - 1].end,
          clipId: clipId
        });

        newClips.push({
          clip: {
            ...fromClipData.clip,
            id: clipId,
            sourceStart: fromClipData.clip.sourceStart + (fromAfterWords[0].start - fromSegment.startTime),
            sourceEnd: fromClipData.clip.sourceStart + (fromAfterWords[fromAfterWords.length - 1].end - fromSegment.startTime),
            timelineStart: fromAfterWords[0].start,
            timelineEnd: fromAfterWords[fromAfterWords.length - 1].end,
            segmentId: segId
          },
          layerId: fromClipData.layerId
        });
      }

      // Process destination segment splits
      if (toBeforeWords.length > 0) {
        segmentIdCounter++;
        clipIdCounter++;
        const segId = `segment-${segmentIdCounter}`;
        const clipId = `clip${clipIdCounter}`;

        newSegments.push({
          ...toSegment,
          id: segId,
          words: toBeforeWords,
          text: toBeforeWords.map(w => w.text).join(' '),
          startTime: toBeforeWords[0].start,
          endTime: toBeforeWords[toBeforeWords.length - 1].end,
          clipId: clipId
        });

        newClips.push({
          clip: {
            ...toClipData.clip,
            id: clipId,
            timelineStart: toBeforeWords[0].start,
            timelineEnd: toBeforeWords[toBeforeWords.length - 1].end,
            sourceEnd: toClipData.clip.sourceStart + (toBeforeWords[toBeforeWords.length - 1].end - toBeforeWords[0].start),
            segmentId: segId
          },
          layerId: toClipData.layerId
        });
      }

      // Insert moved word as its own segment
      segmentIdCounter++;
      clipIdCounter++;
      const movedSegId = `segment-${segmentIdCounter}`;
      const movedClipId = `clip${clipIdCounter}`;

      newSegments.push({
        ...fromSegment,
        id: movedSegId,
        words: [word],
        text: word.text,
        startTime: word.start,
        endTime: word.end,
        clipId: movedClipId
      });

      newClips.push({
        clip: {
          ...fromClipData.clip,
          id: movedClipId,
          sourceStart: fromClipData.clip.sourceStart + (word.start - fromSegment.startTime),
          sourceEnd: fromClipData.clip.sourceStart + (word.end - fromSegment.startTime),
          timelineStart: word.start,
          timelineEnd: word.end,
          segmentId: movedSegId
        },
        layerId: fromClipData.layerId
      });

      if (toAfterWords.length > 0) {
        segmentIdCounter++;
        clipIdCounter++;
        const segId = `segment-${segmentIdCounter}`;
        const clipId = `clip${clipIdCounter}`;

        newSegments.push({
          ...toSegment,
          id: segId,
          words: toAfterWords,
          text: toAfterWords.map(w => w.text).join(' '),
          startTime: toAfterWords[0].start,
          endTime: toAfterWords[toAfterWords.length - 1].end,
          clipId: clipId
        });

        newClips.push({
          clip: {
            ...toClipData.clip,
            id: clipId,
            sourceStart: toClipData.clip.sourceStart + (toAfterWords[0].start - toSegment.startTime),
            sourceEnd: toClipData.clip.sourceStart + (toAfterWords[toAfterWords.length - 1].end - toSegment.startTime),
            timelineStart: toAfterWords[0].start,
            timelineEnd: toAfterWords[toAfterWords.length - 1].end,
            segmentId: segId
          },
          layerId: toClipData.layerId
        });
      }

      // Replace old segments with new segments
      const updatedSegments = prev.transcript.segments.flatMap(s => {
        if (s.id === fromSegmentId || s.id === toSegmentId) {
          if (s.id === fromSegmentId) {
            return newSegments.filter(ns =>
              ns.words[0].start >= fromSegment.startTime &&
              ns.words[0].start < fromSegment.endTime
            );
          }
          if (s.id === toSegmentId) {
            return newSegments.filter(ns =>
              (ns.words[0].start >= toSegment.startTime && ns.words[0].start < toSegment.endTime) ||
              ns.id === movedSegId
            );
          }
        }
        return [s];
      });

      // Replace old clips with new clips
      const updatedLayers = prev.layers.map(layer => ({
        ...layer,
        clips: layer.clips.flatMap(c => {
          if (c.id === fromSegment.clipId || c.id === toSegment.clipId) {
            return newClips
              .filter(nc => nc.layerId === layer.id)
              .map(nc => nc.clip);
          }
          return [c];
        })
      }));

      return {
        ...prev,
        transcript: {
          ...prev.transcript,
          segments: updatedSegments
        },
        layers: updatedLayers
      };
    });
  }, [findClip]);

  // Update segment
  const updateSegment = useCallback((id: string, updates: Partial<Segment>) => {
    setEditData(prev => ({
      ...prev,
      transcript: {
        ...prev.transcript,
        segments: prev.transcript.segments.map(s =>
          s.id === id ? { ...s, ...updates } : s
        )
      }
    }));
  }, []);

  // Reorder segments
  const reorderSegments = useCallback((fromIndex: number, toIndex: number) => {
    setEditData(prev => {
      const newSegments = [...prev.transcript.segments];
      const [moved] = newSegments.splice(fromIndex, 1);
      newSegments.splice(toIndex, 0, moved);

      return {
        ...prev,
        transcript: {
          ...prev.transcript,
          segments: newSegments
        }
      };
    });
  }, []);

  // Update clip
  const updateClip = useCallback((layerId: string, clipId: string, updates: Partial<Clip>) => {
    setEditData(prev => ({
      ...prev,
      layers: prev.layers.map(layer => {
        if (layer.id !== layerId) return layer;
        return {
          ...layer,
          clips: layer.clips.map(clip => {
            if (clip.id !== clipId) return clip;
            return { ...clip, ...updates };
          })
        };
      })
    }));
  }, []);

  // Split clip at time
  const splitClipAtTime = useCallback((clipId: string, timelineTime: number) => {
    setEditData(prev => {
      // Find the clip
      let targetLayer: string | null = null;
      let targetClip: Clip | null = null;

      for (const layer of prev.layers) {
        const clip = layer.clips.find(c => c.id === clipId);
        if (clip) {
          targetLayer = layer.id;
          targetClip = clip;
          break;
        }
      }

      if (!targetClip || !targetLayer) return prev;

      // Create two new clips
      const clip1: Clip = {
        ...targetClip,
        id: `${clipId}-1`,
        timelineEnd: timelineTime,
        sourceEnd: targetClip.sourceStart + (timelineTime - targetClip.timelineStart)
      };

      const clip2: Clip = {
        ...targetClip,
        id: `${clipId}-2`,
        timelineStart: timelineTime,
        sourceStart: targetClip.sourceStart + (timelineTime - targetClip.timelineStart)
      };

      return {
        ...prev,
        layers: prev.layers.map(layer => {
          if (layer.id !== targetLayer) return layer;
          return {
            ...layer,
            clips: layer.clips.flatMap(clip =>
              clip.id === clipId ? [clip1, clip2] : [clip]
            )
          };
        })
      };
    });
  }, []);

  const value: UnifiedEditorContextValue = {
    editData,
    selectedClipId,
    selectedLayerId,
    selectClip,
    segments,
    getSegment,
    getClip,
    getActiveClip,
    deleteWord,
    deleteWordRange,
    deleteMultipleWords,
    moveWord,
    updateSegment,
    reorderSegments,
    updateClip,
    splitClipAtTime,
    shiftTimelineLeft,
    setEditData,
  };

  return (
    <UnifiedEditorContext.Provider value={value}>
      {children}
    </UnifiedEditorContext.Provider>
  );
}

export function useUnifiedEditor() {
  const context = useContext(UnifiedEditorContext);
  if (context === undefined) {
    throw new Error('useUnifiedEditor must be used within a UnifiedEditorProvider');
  }
  return context;
}
