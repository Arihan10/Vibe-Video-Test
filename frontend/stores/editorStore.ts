import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { loadProjectData, type BackendResponse } from '@/lib/data-loader';

// ============================================================================
// TYPES
// ============================================================================

export interface Word {
  text: string;
  start: number; // seconds (timeline position)
  end: number;   // seconds (timeline position)
  sourceStart: number; // seconds (position in source video)
  sourceEnd: number;   // seconds (position in source video)
  confidence?: number;
  speaker?: string;
}

export interface Segment {
  id: string;
  type?: 'video' | 'silence' | 'b-roll'; // Optional type field
  text: string;
  words: Word[];
  startTime: number; // seconds - position on timeline
  endTime: number;   // seconds - position on timeline
  sourceVideo: string;
  sourceStart: number; // position in source video file
  sourceEnd: number;   // position in source video file
  clipId: string; // Reference to timeline clip (1:1 relationship)
  parentSegmentId?: string; // For b-roll: which main segment it belongs to
  offsetFromParent?: number; // For b-roll: offset in seconds from parent segment start
  thumbnails?: string[]; // Array of thumbnail data URLs
}

export interface TimelineClip {
  id: string;
  segmentId?: string; // Reference back to segment (1:1 relationship) - optional for b-roll
  src: string;
  sourceStart: number;  // Position in source video
  sourceEnd: number;
  timelineStart: number; // Position on timeline
  timelineEnd: number;
  layer?: string;       // Optional - "main" or "broll"
  zIndex?: number;      // Optional - rendering priority (higher = on top)
  parentSegmentId?: string; // For b-roll: which main segment it belongs to
}

export interface EditorState {
  // State
  segments: Segment[];
  clips: TimelineClip[];
  duration: number;

  // Segment/Transcript Actions
  deleteWord: (segmentId: string, wordIndex: number) => void;
  deleteMultipleWords: (words: Array<{ segmentId: string; wordIndex: number }>) => void;
  moveWord: (fromSegId: string, fromIdx: number, toSegId: string, toIdx: number) => void;
  moveMultipleWords: (words: Array<{ segmentId: string; wordIndex: number }>, targetSegmentId: string, targetWordIndex: number) => void;
  reorderSegments: (fromIndex: number, toIndex: number) => void;

  // Timeline Actions
  updateClip: (clipId: string, updates: { timelineStart?: number; timelineEnd?: number }) => void;
  splitClipAtTime: (clipId: string, timelineTime: number) => void;
  setDuration: (duration: number) => void;

  // Utilities
  getSegmentByClipId: (clipId: string) => Segment | undefined;
  getClipBySegmentId: (segmentId: string) => TimelineClip | undefined;

  // Dynamic data loading
  loadFromBackendResponse: (response: BackendResponse) => void;
}

// ============================================================================
// INITIALIZATION
// ============================================================================

function initializeFromProjectData(): Pick<EditorState, 'segments' | 'clips' | 'duration'> {
  const projectData = loadProjectData();

  // Convert data-loader format to store format
  const segments: Segment[] = projectData.segments.map(seg => ({
    id: seg.id,
    text: seg.text,
    words: seg.words,
    startTime: seg.timelineStart,
    endTime: seg.timelineEnd,
    sourceVideo: seg.sourceVideo,
    sourceStart: seg.sourceStart,
    sourceEnd: seg.sourceEnd,
    clipId: seg.clipId,
    parentSegmentId: seg.parentSegmentId,
    offsetFromParent: seg.offsetFromParent,
    thumbnails: seg.thumbnails, // Preserve thumbnails
  }));

  const clips: TimelineClip[] = projectData.clips;

  return { segments, clips, duration: projectData.duration };
}

// ============================================================================
// STORE
// ============================================================================

export const useEditorStore = create<EditorState>()(
  devtools(
    (set, get) => ({
      ...initializeFromProjectData(),

      // ========================================================================
      // DELETE WORD
      // ========================================================================
      deleteWord: (segmentId: string, wordIndex: number) => {
        set((state: EditorState) => {
          const segment = state.segments.find((s: Segment) => s.id === segmentId);
          if (!segment) return state;

          const word = segment.words[wordIndex];
          if (!word) return state;

          const leftWords = segment.words.slice(0, wordIndex);
          const rightWords = segment.words.slice(wordIndex + 1);
          const timeRemoved = word.end - word.start;

          // Case 1: No words left - delete entire segment and clip
          if (leftWords.length === 0 && rightWords.length === 0) {
            const totalTimeRemoved = segment.endTime - segment.startTime;

            return {
              segments: state.segments
                .filter(s => s.id !== segmentId)
                .map(s => s.startTime > segment.startTime ? {
                  ...s,
                  startTime: s.startTime - totalTimeRemoved,
                  endTime: s.endTime - totalTimeRemoved,
                  words: s.words.map(w => ({
                    ...w,
                    start: w.start - totalTimeRemoved,
                    end: w.end - totalTimeRemoved,
                  }))
                } : s),
              clips: state.clips
                .filter(c => c.id !== segment.clipId)
                .map(c => c.timelineStart > segment.startTime ? {
                  ...c,
                  timelineStart: c.timelineStart - totalTimeRemoved,
                  timelineEnd: c.timelineEnd - totalTimeRemoved,
                } : c),
              duration: state.duration - totalTimeRemoved,
            };
          }

          // Case 2: Words remain - update segment and clip
          const remainingWords = [...leftWords, ...rightWords];
          const updatedSegment: Segment = {
            ...segment,
            words: remainingWords,
            text: remainingWords.map(w => w.text).join(' '),
            startTime: remainingWords[0].start,
            endTime: remainingWords[remainingWords.length - 1].end,
            sourceStart: remainingWords[0].sourceStart,
            sourceEnd: remainingWords[remainingWords.length - 1].sourceEnd,
          };

          const clip = state.clips.find(c => c.id === segment.clipId);
          if (!clip) return state;

          const updatedClip: TimelineClip = {
            ...clip,
            timelineStart: updatedSegment.startTime,
            timelineEnd: updatedSegment.endTime,
            sourceStart: updatedSegment.sourceStart,
            sourceEnd: updatedSegment.sourceEnd,
          };

          return {
            segments: state.segments.map(s => {
              if (s.id === segmentId) return updatedSegment;
              if (s.startTime > segment.endTime) {
                return {
                  ...s,
                  startTime: s.startTime - timeRemoved,
                  endTime: s.endTime - timeRemoved,
                  words: s.words.map(w => ({
                    ...w,
                    start: w.start - timeRemoved,
                    end: w.end - timeRemoved,
                  }))
                };
              }
              return s;
            }),
            clips: state.clips.map(c => {
              if (c.id === segment.clipId) return updatedClip;
              if (c.timelineStart > segment.endTime) {
                return {
                  ...c,
                  timelineStart: c.timelineStart - timeRemoved,
                  timelineEnd: c.timelineEnd - timeRemoved,
                };
              }
              return c;
            }),
            duration: state.duration - timeRemoved,
          };
        }, false, 'deleteWord');
      },

      // ========================================================================
      // DELETE MULTIPLE WORDS
      // ========================================================================
      deleteMultipleWords: (words) => {
        if (words.length === 0) return;

        // Group by segment and delete from highest index to lowest to maintain indices
        const wordsBySegment = new Map<string, number[]>();
        for (const { segmentId, wordIndex } of words) {
          if (!wordsBySegment.has(segmentId)) {
            wordsBySegment.set(segmentId, []);
          }
          wordsBySegment.get(segmentId)!.push(wordIndex);
        }

        // Sort indices in descending order for each segment
        for (const [segmentId, indices] of wordsBySegment.entries()) {
          wordsBySegment.set(segmentId, indices.sort((a, b) => b - a));
        }

        // Delete words one by one (from highest index to lowest)
        const { deleteWord } = get();
        for (const [segmentId, indices] of wordsBySegment.entries()) {
          for (const wordIndex of indices) {
            deleteWord(segmentId, wordIndex);
          }
        }
      },

      // ========================================================================
      // MOVE WORD
      // ========================================================================
      moveWord: (fromSegmentId, fromWordIndex, toSegmentId, toWordIndex) => {
        set((state) => {
          const fromSegment = state.segments.find(s => s.id === fromSegmentId);
          const toSegment = state.segments.find(s => s.id === toSegmentId);

          if (!fromSegment || !toSegment) return state;

          const word = fromSegment.words[fromWordIndex];
          if (!word) return state;

          // Same segment - just reorder words
          if (fromSegmentId === toSegmentId) {
            const newWords = [...fromSegment.words];
            newWords.splice(fromWordIndex, 1);
            const adjustedIdx = fromWordIndex < toWordIndex ? toWordIndex - 1 : toWordIndex;
            newWords.splice(adjustedIdx, 0, word);

            const updatedSegment: Segment = {
              ...fromSegment,
              words: newWords,
              text: newWords.map(w => w.text).join(' '),
            };

            return {
              ...state,
              segments: state.segments.map(s => s.id === fromSegmentId ? updatedSegment : s),
            };
          }

          // Different segments - for now just move the word without splitting
          const newFromWords = fromSegment.words.filter((_, i) => i !== fromWordIndex);
          const newToWords = [...toSegment.words];
          newToWords.splice(toWordIndex, 0, word);

          const updatedFromSegment: Segment = {
            ...fromSegment,
            words: newFromWords,
            text: newFromWords.map(w => w.text).join(' '),
            startTime: newFromWords.length > 0 ? newFromWords[0].start : fromSegment.startTime,
            endTime: newFromWords.length > 0 ? newFromWords[newFromWords.length - 1].end : fromSegment.endTime,
          };

          const updatedToSegment: Segment = {
            ...toSegment,
            words: newToWords,
            text: newToWords.map(w => w.text).join(' '),
            startTime: newToWords[0].start,
            endTime: newToWords[newToWords.length - 1].end,
          };

          return {
            segments: state.segments
              .filter(s => newFromWords.length === 0 ? s.id !== fromSegmentId : true)
              .map(s => {
                if (s.id === fromSegmentId) return updatedFromSegment;
                if (s.id === toSegmentId) return updatedToSegment;
                return s;
              }),
            clips: state.clips
              .filter(c => newFromWords.length === 0 ? c.segmentId !== fromSegmentId : true)
              .map(c => {
                if (c.segmentId === fromSegmentId && newFromWords.length > 0) {
                  return {
                    ...c,
                    timelineStart: updatedFromSegment.startTime,
                    timelineEnd: updatedFromSegment.endTime,
                  };
                }
                if (c.segmentId === toSegmentId) {
                  return {
                    ...c,
                    timelineStart: updatedToSegment.startTime,
                    timelineEnd: updatedToSegment.endTime,
                  };
                }
                return c;
              }),
            duration: state.duration,
          };
        }, false, 'moveWord');
      },

      // ========================================================================
      // MOVE MULTIPLE WORDS
      // ========================================================================
      moveMultipleWords: (words, targetSegmentId, targetWordIndex) => {
        set((state) => {
          if (words.length === 0) return state;

          let nextId = Math.max(...state.segments.map((s: Segment) => parseInt(s.id.split('-')[1]) || 0)) + 1;

          // Step 1: Group words by their source segment, preserving order
          const wordsBySourceSegment = new Map<string, Array<{ word: Word; wordIndex: number }>>();
          for (const { segmentId, wordIndex } of words) {
            const segment = state.segments.find((s: Segment) => s.id === segmentId);
            if (segment && segment.words[wordIndex]) {
              if (!wordsBySourceSegment.has(segmentId)) {
                wordsBySourceSegment.set(segmentId, []);
              }
              wordsBySourceSegment.get(segmentId)!.push({
                word: segment.words[wordIndex],
                wordIndex,
              });
            }
          }

          // Step 2: Process source segments - split them and remove selected words
          let newSegments = [...state.segments];
          const segmentsToRemove: string[] = [];

          for (const [segmentId, wordData] of wordsBySourceSegment.entries()) {
            const segmentIndex = newSegments.findIndex((s: Segment) => s.id === segmentId);
            if (segmentIndex === -1) continue;

            const segment = newSegments[segmentIndex];
            const indicesToRemove = wordData.map(w => w.wordIndex).sort((a, b) => a - b);

            // Split segment at each removed word boundary
            const replacementSegments: Segment[] = [];
            let currentGroup: Word[] = [];

            for (let wIdx = 0; wIdx < segment.words.length; wIdx++) {
              if (indicesToRemove.includes(wIdx)) {
                // This word is being removed - save current group if any
                if (currentGroup.length > 0) {
                  replacementSegments.push({
                    ...segment,
                    id: `segment-${nextId++}`,
                    words: currentGroup,
                    text: currentGroup.map((w: Word) => w.text).join(' '),
                    startTime: currentGroup[0].start,
                    endTime: currentGroup[currentGroup.length - 1].end,
                    sourceStart: currentGroup[0].start, // Preserve source timing
                    sourceEnd: currentGroup[currentGroup.length - 1].end,
                    clipId: `clip-${nextId - 1}`,
                  });
                  currentGroup = [];
                }
              } else {
                // This word stays - add to current group
                currentGroup.push(segment.words[wIdx]);
              }
            }

            // Add final group if any
            if (currentGroup.length > 0) {
              replacementSegments.push({
                ...segment,
                id: `segment-${nextId++}`,
                words: currentGroup,
                text: currentGroup.map((w: Word) => w.text).join(' '),
                startTime: currentGroup[0].start,
                endTime: currentGroup[currentGroup.length - 1].end,
                sourceStart: currentGroup[0].sourceStart, // Use source video timing
                sourceEnd: currentGroup[currentGroup.length - 1].sourceEnd,
                clipId: `clip-${nextId - 1}`,
              });
            }

            // Replace the segment
            if (replacementSegments.length === 0) {
              // Remove entire segment
              newSegments.splice(segmentIndex, 1);
              segmentsToRemove.push(segmentId);
            } else {
              newSegments.splice(segmentIndex, 1, ...replacementSegments);
            }
          }

          // Step 3: Find target segment and split at drop position
          const targetSegmentIndex = newSegments.findIndex((s: Segment) => s.id === targetSegmentId);
          if (targetSegmentIndex === -1) {
            // Target doesn't exist, just return with deletions
            return {
              segments: newSegments,
              clips: state.clips.filter((c: TimelineClip) => !c.segmentId || !segmentsToRemove.includes(c.segmentId)),
              duration: state.duration,
            };
          }

          const targetSegment = newSegments[targetSegmentIndex];
          const adjustedTargetWordIndex = Math.min(targetWordIndex, targetSegment.words.length);

          // Split target segment
          const beforeWords = targetSegment.words.slice(0, adjustedTargetWordIndex);
          const afterWords = targetSegment.words.slice(adjustedTargetWordIndex);

          const targetReplacements: Segment[] = [];

          // Add "before" segment if it has words
          if (beforeWords.length > 0) {
            targetReplacements.push({
              ...targetSegment,
              id: `segment-${nextId++}`,
              words: beforeWords,
              text: beforeWords.map((w: Word) => w.text).join(' '),
              startTime: beforeWords[0].start,
              endTime: beforeWords[beforeWords.length - 1].end,
              sourceStart: beforeWords[0].sourceStart, // Use source video timing
              sourceEnd: beforeWords[beforeWords.length - 1].sourceEnd,
              clipId: `clip-${nextId - 1}`,
            });
          }

          // Step 4: Insert moved words grouped by their original segment
          // Preserve the order from the original selection
          const seenSegments = new Set<string>();
          for (const { segmentId } of words) {
            if (!seenSegments.has(segmentId)) {
              seenSegments.add(segmentId);
              const wordsFromThisSegment = wordsBySourceSegment.get(segmentId);
              if (wordsFromThisSegment) {
                const segmentWords = wordsFromThisSegment.map(w => w.word);
                const sourceSegment = state.segments.find((s: Segment) => s.id === segmentId);

                targetReplacements.push({
                  ...sourceSegment!,
                  id: `segment-${nextId++}`,
                  words: segmentWords,
                  text: segmentWords.map((w: Word) => w.text).join(' '),
                  startTime: segmentWords[0].start,
                  endTime: segmentWords[segmentWords.length - 1].end,
                  sourceStart: segmentWords[0].sourceStart, // Use source video timing
                  sourceEnd: segmentWords[segmentWords.length - 1].sourceEnd,
                  clipId: `clip-${nextId - 1}`,
                });
              }
            }
          }

          // Add "after" segment if it has words
          if (afterWords.length > 0) {
            targetReplacements.push({
              ...targetSegment,
              id: `segment-${nextId++}`,
              words: afterWords,
              text: afterWords.map((w: Word) => w.text).join(' '),
              startTime: afterWords[0].start,
              endTime: afterWords[afterWords.length - 1].end,
              sourceStart: afterWords[0].sourceStart, // Use source video timing
              sourceEnd: afterWords[afterWords.length - 1].sourceEnd,
              clipId: `clip-${nextId - 1}`,
            });
          }

          // Replace target segment with split segments
          newSegments.splice(targetSegmentIndex, 1, ...targetReplacements);

          // Step 5: Recalculate timeline positions based on new segment order
          // Timeline should be continuous - each segment starts where the previous one ended
          let currentTimelinePosition = 0;
          const recalculatedSegments: Segment[] = [];

          for (const seg of newSegments) {
            const segmentDuration = seg.endTime - seg.startTime;

            // Update segment with new timeline position
            const updatedSegment: Segment = {
              ...seg,
              startTime: currentTimelinePosition,
              endTime: currentTimelinePosition + segmentDuration,
              words: seg.words.map((w: Word) => {
                const wordDuration = w.end - w.start;
                const wordOffsetInSegment = w.start - seg.startTime;
                return {
                  ...w,
                  start: currentTimelinePosition + wordOffsetInSegment,
                  end: currentTimelinePosition + wordOffsetInSegment + wordDuration,
                };
              }),
            };

            recalculatedSegments.push(updatedSegment);
            currentTimelinePosition += segmentDuration;
          }

          // Step 6: Create clips for recalculated segments
          const newClips: TimelineClip[] = recalculatedSegments.map((seg: Segment) => ({
            id: seg.clipId,
            segmentId: seg.id,
            src: seg.sourceVideo,
            sourceStart: seg.sourceStart, // Original position in source video
            sourceEnd: seg.sourceEnd,     // Original position in source video
            timelineStart: seg.startTime, // New position on timeline
            timelineEnd: seg.endTime,     // New position on timeline
          }));

          return {
            segments: recalculatedSegments,
            clips: newClips,
            duration: currentTimelinePosition, // Update total duration
          };
        }, false, 'moveMultipleWords');
      },

      // ========================================================================
      // REORDER SEGMENTS
      // ========================================================================
      reorderSegments: (fromIndex, toIndex) => {
        set((state) => {
          // Separate main segments and b-roll segments
          const mainSegments = state.segments.filter(s => !s.parentSegmentId);
          const brollSegments = state.segments.filter(s => s.parentSegmentId);

          // Reorder only the main segments
          const reorderedMainSegments = [...mainSegments];
          const [movedSegment] = reorderedMainSegments.splice(fromIndex, 1);
          reorderedMainSegments.splice(toIndex, 0, movedSegment);

          // Recalculate timeline positions for main segments
          let currentTimelinePosition = 0;
          const recalculatedSegments: Segment[] = [];
          const recalculatedBrollSegments: Segment[] = [];

          for (const seg of reorderedMainSegments) {
            const segmentDuration = seg.endTime - seg.startTime;

            // Update main segment with new timeline position
            const updatedSegment: Segment = {
              ...seg,
              startTime: currentTimelinePosition,
              endTime: currentTimelinePosition + segmentDuration,
              words: seg.words.map((w: Word) => {
                const wordDuration = w.end - w.start;
                const wordOffsetInSegment = w.start - seg.startTime;
                return {
                  ...w,
                  start: currentTimelinePosition + wordOffsetInSegment,
                  end: currentTimelinePosition + wordOffsetInSegment + wordDuration,
                };
              }),
            };

            recalculatedSegments.push(updatedSegment);

            // Update all b-rolls that belong to this main segment
            const associatedBrolls = brollSegments.filter(b => b.parentSegmentId === seg.id);
            for (const broll of associatedBrolls) {
              const brollDuration = broll.endTime - broll.startTime;
              const offset = broll.offsetFromParent || 0;

              const updatedBroll: Segment = {
                ...broll,
                startTime: currentTimelinePosition + offset,
                endTime: currentTimelinePosition + offset + brollDuration,
              };

              recalculatedBrollSegments.push(updatedBroll);
            }

            currentTimelinePosition += segmentDuration;
          }

          // Combine main segments and b-rolls
          const allRecalculatedSegments = [...recalculatedSegments, ...recalculatedBrollSegments];

          // Update clips to match new timeline positions
          const newClips: TimelineClip[] = allRecalculatedSegments.map((seg: Segment) => {
            const clip = state.clips.find(c => c.id === seg.clipId);
            return {
              ...clip!,
              timelineStart: seg.startTime,
              timelineEnd: seg.endTime,
            };
          });

          return {
            segments: allRecalculatedSegments,
            clips: newClips,
            duration: currentTimelinePosition,
          };
        }, false, 'reorderSegments');
      },

      // ========================================================================
      // UPDATE CLIP (Timeline changes)
      // ========================================================================
      updateClip: (clipId, updates) => {
        console.log('📦 Zustand.updateClip called:', { clipId, updates });
        set((state) => {
          const clip = state.clips.find(c => c.id === clipId);
          if (!clip) {
            console.warn('⚠️ Clip not found:', clipId);
            return state;
          }

          const segment = state.segments.find(s => s.id === clip.segmentId);
          if (!segment) {
            console.warn('⚠️ Segment not found for clip:', clip.segmentId);
            return state;
          }

          const newStart = updates.timelineStart ?? clip.timelineStart;
          const newEnd = updates.timelineEnd ?? clip.timelineEnd;
          const newDuration = newEnd - newStart;
          const oldDuration = segment.endTime - segment.startTime;
          const scale = newDuration / oldDuration;

          console.log('📦 Zustand updating clip position:', {
            clipId,
            oldPosition: { start: clip.timelineStart, end: clip.timelineEnd },
            newPosition: { start: newStart, end: newEnd },
            segmentId: segment.id,
          });

          // Update clip
          const updatedClip: TimelineClip = {
            ...clip,
            timelineStart: newStart,
            timelineEnd: newEnd,
          };

          // Update segment words to match new timing
          const updatedSegment: Segment = {
            ...segment,
            startTime: newStart,
            endTime: newEnd,
            words: segment.words.map(w => {
              const relativeStart = w.start - segment.startTime;
              const relativeEnd = w.end - segment.startTime;
              return {
                ...w,
                start: newStart + relativeStart * scale,
                end: newStart + relativeEnd * scale,
              };
            }),
          };

          console.log('✅ Zustand update complete');

          return {
            ...state,
            segments: state.segments.map(s => s.id === segment.id ? updatedSegment : s),
            clips: state.clips.map(c => c.id === clipId ? updatedClip : c),
          };
        }, false, 'updateClip');
      },

      // ========================================================================
      // SPLIT CLIP AT TIME
      // ========================================================================
      splitClipAtTime: (clipId, timelineTime) => {
        set((state) => {
          const clip = state.clips.find(c => c.id === clipId);
          if (!clip) return state;

          const segment = state.segments.find(s => s.id === clip.segmentId);
          if (!segment) return state;

          // Find the word index at this time
          let splitWordIndex = segment.words.findIndex(
            w => timelineTime >= w.start && timelineTime < w.end
          );

          if (splitWordIndex === -1) return state;

          // Split into two segments
          const leftWords = segment.words.slice(0, splitWordIndex + 1);
          const rightWords = segment.words.slice(splitWordIndex + 1);

          if (rightWords.length === 0) return state;

          const leftSegment: Segment = {
            ...segment,
            id: `${segment.id}-left`,
            words: leftWords,
            text: leftWords.map(w => w.text).join(' '),
            endTime: leftWords[leftWords.length - 1].end,
            sourceStart: leftWords[0].sourceStart,
            sourceEnd: leftWords[leftWords.length - 1].sourceEnd,
            clipId: `${clip.id}-left`,
          };

          const rightSegment: Segment = {
            ...segment,
            id: `${segment.id}-right`,
            words: rightWords,
            text: rightWords.map(w => w.text).join(' '),
            startTime: rightWords[0].start,
            sourceStart: rightWords[0].sourceStart,
            sourceEnd: rightWords[rightWords.length - 1].sourceEnd,
            clipId: `${clip.id}-right`,
          };

          const leftClip: TimelineClip = {
            ...clip,
            id: `${clip.id}-left`,
            segmentId: leftSegment.id,
            timelineEnd: leftSegment.endTime,
            sourceStart: leftSegment.sourceStart,
            sourceEnd: leftSegment.sourceEnd,
          };

          const rightClip: TimelineClip = {
            ...clip,
            id: `${clip.id}-right`,
            segmentId: rightSegment.id,
            timelineStart: rightSegment.startTime,
            sourceStart: rightSegment.sourceStart,
            sourceEnd: rightSegment.sourceEnd,
          };

          return {
            segments: state.segments.flatMap(s =>
              s.id === segment.id ? [leftSegment, rightSegment] : [s]
            ),
            clips: state.clips.flatMap(c =>
              c.id === clipId ? [leftClip, rightClip] : [c]
            ),
            duration: state.duration,
          };
        }, false, 'splitClipAtTime');
      },

      // ========================================================================
      // SET DURATION
      // ========================================================================
      setDuration: (duration: number) => {
        set({ duration }, false, 'setDuration');
      },

      // ========================================================================
      // UTILITIES
      // ========================================================================
      getSegmentByClipId: (clipId) => {
        const state = get();
        const clip = state.clips.find(c => c.id === clipId);
        if (!clip) return undefined;
        return state.segments.find(s => s.id === clip.segmentId);
      },

      getClipBySegmentId: (segmentId: string) => {
        const state = get();
        const segment = state.segments.find((s: Segment) => s.id === segmentId);
        if (!segment) return undefined;
        return state.clips.find((c: TimelineClip) => c.id === segment.clipId);
      },

      // ========================================================================
      // DYNAMIC DATA LOADING
      // ========================================================================
      loadFromBackendResponse: (response: BackendResponse) => {
        console.log('🔄 Loading data from backend response...');
        const projectData = loadProjectData(response);

        // Convert data-loader format to store format (timelineStart/End -> startTime/endTime)
        const segments: Segment[] = projectData.segments.map(seg => ({
          id: seg.id,
          text: seg.text,
          words: seg.words,
          startTime: seg.timelineStart,
          endTime: seg.timelineEnd,
          sourceVideo: seg.sourceVideo,
          sourceStart: seg.sourceStart,
          sourceEnd: seg.sourceEnd,
          clipId: seg.clipId,
          parentSegmentId: seg.parentSegmentId,
          offsetFromParent: seg.offsetFromParent,
          thumbnails: seg.thumbnails,
        }));

        set({
          segments,
          clips: projectData.clips,
          duration: projectData.duration,
        }, false, 'loadFromBackendResponse');

        console.log('✅ Data loaded successfully:', {
          segments: segments.length,
          clips: projectData.clips.length,
          duration: projectData.duration,
        });
      },
    }),
    { name: 'EditorStore' }
  )
);
