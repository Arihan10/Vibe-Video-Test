'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';
import transcriptData from '@/lib/mockTranscript2.json';

// Word with timing information
export interface Word {
  text: string;
  start: number; // in seconds
  end: number; // in seconds
  confidence?: number;
  speaker?: string;
}

// Segment containing multiple words
export interface Segment {
  id: string;
  type: 'video' | 'b-roll' | 'silence';
  text: string;
  words: Word[];
  startTime: number; // in seconds
  endTime: number; // in seconds
  sourceVideo: string;
  bRollFor?: string; // ID of the segment this is b-roll for
}

interface TranscriptState {
  segmentsById: Record<string, Segment>;
  segmentOrder: string[];
  updateSegment: (id: string, patch: Partial<Segment>) => void;
  reorderSegments: (newOrder: string[]) => void;
  deleteWord: (segmentId: string, wordIndex: number) => void;
  deleteMultipleWords: (words: Array<{ segmentId: string; wordIndex: number }>) => void;
  moveWord: (fromSegmentId: string, fromWordIndex: number, toSegmentId: string, toWordIndex: number) => void;
  removeSegment: (segmentId: string) => void;
}

const TranscriptContext = createContext<TranscriptState | undefined>(undefined);

// Convert transcript JSON to normalized structure
function initializeTranscriptData() {
  const segmentsById: Record<string, Segment> = {};
  const segmentOrder: string[] = [];

  transcriptData.segments.forEach((segment, index) => {
    const id = `segment-${index + 1}`;

    // Find words that belong to this segment
    const segmentWords = transcriptData.words.filter(
      (word) => word.start >= segment.start && word.end <= segment.end
    );

    segmentsById[id] = {
      id,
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
    };

    segmentOrder.push(id);
  });

  return { segmentsById, segmentOrder };
}

export function TranscriptProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState(() => initializeTranscriptData());

  const updateSegment = useCallback((id: string, patch: Partial<Segment>) => {
    setState((prev) => ({
      ...prev,
      segmentsById: {
        ...prev.segmentsById,
        [id]: {
          ...prev.segmentsById[id],
          ...patch,
        },
      },
    }));
  }, []);

  const reorderSegments = useCallback((newOrder: string[]) => {
    setState((prev) => ({
      ...prev,
      segmentOrder: newOrder,
    }));
  }, []);

  const deleteWord = useCallback((segmentId: string, wordIndex: number) => {
    setState((prev) => {
      const segment = prev.segmentsById[segmentId];
      if (!segment) return prev;

      const newWords = [...segment.words];
      newWords.splice(wordIndex, 1);

      const newText = newWords.map(w => w.text).join(' ');

      // If segment is now empty, remove it
      if (newWords.length === 0) {
        const newSegmentsById = { ...prev.segmentsById };
        delete newSegmentsById[segmentId];
        return {
          segmentsById: newSegmentsById,
          segmentOrder: prev.segmentOrder.filter(id => id !== segmentId),
        };
      }

      return {
        ...prev,
        segmentsById: {
          ...prev.segmentsById,
          [segmentId]: {
            ...segment,
            words: newWords,
            text: newText,
          },
        },
      };
    });
  }, []);

  const deleteMultipleWords = useCallback((words: Array<{ segmentId: string; wordIndex: number }>) => {
    setState((prev) => {
      // Group words by segment
      const wordsBySegment = new Map<string, Set<number>>();
      for (const { segmentId, wordIndex } of words) {
        if (!wordsBySegment.has(segmentId)) {
          wordsBySegment.set(segmentId, new Set());
        }
        wordsBySegment.get(segmentId)!.add(wordIndex);
      }

      const newSegmentsById = { ...prev.segmentsById };
      const segmentsToRemove = new Set<string>();

      // Update each affected segment
      for (const [segmentId, wordIndices] of wordsBySegment.entries()) {
        const segment = newSegmentsById[segmentId];
        if (!segment) continue;

        const newWords = segment.words.filter((_, idx) => !wordIndices.has(idx));

        if (newWords.length === 0) {
          segmentsToRemove.add(segmentId);
          delete newSegmentsById[segmentId];
        } else {
          newSegmentsById[segmentId] = {
            ...segment,
            words: newWords,
            text: newWords.map(w => w.text).join(' '),
          };
        }
      }

      return {
        segmentsById: newSegmentsById,
        segmentOrder: prev.segmentOrder.filter(id => !segmentsToRemove.has(id)),
      };
    });
  }, []);

  const removeSegment = useCallback((segmentId: string) => {
    setState((prev) => {
      const newSegmentsById = { ...prev.segmentsById };
      delete newSegmentsById[segmentId];

      return {
        segmentsById: newSegmentsById,
        segmentOrder: prev.segmentOrder.filter(id => id !== segmentId),
      };
    });
  }, []);

  const moveWord = useCallback((
    fromSegmentId: string,
    fromWordIndex: number,
    toSegmentId: string,
    toWordIndex: number
  ) => {
    setState((prev) => {
      const fromSegment = prev.segmentsById[fromSegmentId];
      const toSegment = prev.segmentsById[toSegmentId];

      if (!fromSegment || !toSegment) return prev;

      // Same position - no-op
      if (fromSegmentId === toSegmentId && fromWordIndex === toWordIndex) {
        return prev;
      }

      const wordToMove = fromSegment.words[fromWordIndex];
      if (!wordToMove) return prev;

      const newSegmentsById = { ...prev.segmentsById };
      let newSegmentOrder = [...prev.segmentOrder];
      let nextId = Math.max(...Object.keys(newSegmentsById).map(k => parseInt(k.split('-')[1]) || 0)) + 1;

      const fromSegmentIndex = newSegmentOrder.indexOf(fromSegmentId);
      const toSegmentIndex = newSegmentOrder.indexOf(toSegmentId);

      // Split source segment
      const sourceBeforeWords = fromSegment.words.slice(0, fromWordIndex);
      const sourceAfterWords = fromSegment.words.slice(fromWordIndex + 1);

      // Split target segment
      const targetBeforeWords = toSegment.words.slice(0, toWordIndex);
      const targetAfterWords = toSegment.words.slice(toWordIndex);

      const newSegments: Array<{ id: string; segment: Segment }> = [];

      const sourceFirst = fromSegmentIndex < toSegmentIndex;

      if (sourceFirst) {
        // Process source splits
        if (sourceBeforeWords.length > 0) {
          const id = `segment-${nextId++}`;
          newSegments.push({
            id,
            segment: {
              ...fromSegment,
              id,
              words: sourceBeforeWords,
              text: sourceBeforeWords.map(w => w.text).join(' '),
            },
          });
        }
        if (sourceAfterWords.length > 0) {
          const id = `segment-${nextId++}`;
          newSegments.push({
            id,
            segment: {
              ...fromSegment,
              id,
              words: sourceAfterWords,
              text: sourceAfterWords.map(w => w.text).join(' '),
            },
          });
        }

        // Keep segments between source and target
        for (let i = fromSegmentIndex + 1; i < toSegmentIndex; i++) {
          const id = newSegmentOrder[i];
          newSegments.push({ id, segment: newSegmentsById[id] });
        }

        // Process target splits
        if (targetBeforeWords.length > 0) {
          const id = `segment-${nextId++}`;
          newSegments.push({
            id,
            segment: {
              ...toSegment,
              id,
              words: targetBeforeWords,
              text: targetBeforeWords.map(w => w.text).join(' '),
            },
          });
        }
        // Moved word as its own segment
        const movedId = `segment-${nextId++}`;
        newSegments.push({
          id: movedId,
          segment: {
            ...fromSegment,
            id: movedId,
            words: [wordToMove],
            text: wordToMove.text,
          },
        });
        if (targetAfterWords.length > 0) {
          const id = `segment-${nextId++}`;
          newSegments.push({
            id,
            segment: {
              ...toSegment,
              id,
              words: targetAfterWords,
              text: targetAfterWords.map(w => w.text).join(' '),
            },
          });
        }

        // Remove old segments
        for (const key of newSegmentOrder.slice(fromSegmentIndex, toSegmentIndex + 1)) {
          delete newSegmentsById[key];
        }

        // Insert new segments
        newSegments.forEach(({ id, segment }) => {
          newSegmentsById[id] = segment;
        });

        // Update order
        const newIds = newSegments.map(s => s.id);
        newSegmentOrder.splice(fromSegmentIndex, toSegmentIndex - fromSegmentIndex + 1, ...newIds);
      } else {
        // Target comes before source
        // Process target splits
        if (targetBeforeWords.length > 0) {
          const id = `segment-${nextId++}`;
          newSegments.push({
            id,
            segment: {
              ...toSegment,
              id,
              words: targetBeforeWords,
              text: targetBeforeWords.map(w => w.text).join(' '),
            },
          });
        }
        // Moved word as its own segment
        const movedId = `segment-${nextId++}`;
        newSegments.push({
          id: movedId,
          segment: {
            ...fromSegment,
            id: movedId,
            words: [wordToMove],
            text: wordToMove.text,
          },
        });
        if (targetAfterWords.length > 0) {
          const id = `segment-${nextId++}`;
          newSegments.push({
            id,
            segment: {
              ...toSegment,
              id,
              words: targetAfterWords,
              text: targetAfterWords.map(w => w.text).join(' '),
            },
          });
        }

        // Keep segments between target and source
        for (let i = toSegmentIndex + 1; i < fromSegmentIndex; i++) {
          const id = newSegmentOrder[i];
          newSegments.push({ id, segment: newSegmentsById[id] });
        }

        // Process source splits
        if (sourceBeforeWords.length > 0) {
          const id = `segment-${nextId++}`;
          newSegments.push({
            id,
            segment: {
              ...fromSegment,
              id,
              words: sourceBeforeWords,
              text: sourceBeforeWords.map(w => w.text).join(' '),
            },
          });
        }
        if (sourceAfterWords.length > 0) {
          const id = `segment-${nextId++}`;
          newSegments.push({
            id,
            segment: {
              ...fromSegment,
              id,
              words: sourceAfterWords,
              text: sourceAfterWords.map(w => w.text).join(' '),
            },
          });
        }

        // Remove old segments
        for (const key of newSegmentOrder.slice(toSegmentIndex, fromSegmentIndex + 1)) {
          delete newSegmentsById[key];
        }

        // Insert new segments
        newSegments.forEach(({ id, segment }) => {
          newSegmentsById[id] = segment;
        });

        // Update order
        const newIds = newSegments.map(s => s.id);
        newSegmentOrder.splice(toSegmentIndex, fromSegmentIndex - toSegmentIndex + 1, ...newIds);
      }

      return {
        segmentsById: newSegmentsById,
        segmentOrder: newSegmentOrder,
      };
    });
  }, []);

  const value: TranscriptState = {
    segmentsById: state.segmentsById,
    segmentOrder: state.segmentOrder,
    updateSegment,
    reorderSegments,
    deleteWord,
    deleteMultipleWords,
    moveWord,
    removeSegment,
  };

  return <TranscriptContext.Provider value={value}>{children}</TranscriptContext.Provider>;
}

export function useTranscript() {
  const context = useContext(TranscriptContext);
  if (context === undefined) {
    throw new Error('useTranscript must be used within a TranscriptProvider');
  }
  return context;
}
