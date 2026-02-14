"use client";

import { useState, useMemo } from "react";
import { usePlayer } from "@/contexts/PlayerContext";
import transcriptData from "@/lib/mockTranscript2.json";

type Word = {
  text: string;
  start: number;
  end: number;
};

type Segment = {
  id: number;
  type: "video" | "b-roll" | "silence";
  text: string;
  words: Word[];
  startTime: number;
  endTime: number;
  sourceVideo: string;
  bRollFor?: number;
};

// Convert new transcript format (milliseconds) to internal format (seconds)
const convertTranscript = (): Segment[] => {
  return transcriptData.segments.map((segment, index) => {
    // Find words that belong to this segment
    const segmentWords = transcriptData.words.filter(
      (word) => word.start >= segment.start && word.end <= segment.end
    );

    return {
      id: index + 1,
      type: "video" as const,
      text: segment.text,
      words: segmentWords.map((word) => ({
        text: word.text,
        start: word.start / 1000, // Convert ms to seconds
        end: word.end / 1000,
      })),
      startTime: segment.start / 1000, // Convert ms to seconds
      endTime: segment.end / 1000,
      sourceVideo: "main.mp4",
    };
  });
};

export default function SegmentDisplay() {
  const { currentTime, seek } = usePlayer();
  const initialSegments = useMemo(() => convertTranscript(), []);
  const [segments, setSegments] = useState(initialSegments);
  const [selectedWord, setSelectedWord] = useState<{ segmentId: number; wordIndex: number } | null>(null);
  const [selectedWords, setSelectedWords] = useState<Array<{ segmentId: number; wordIndex: number }>>([]);
  const [activeSegmentId, setActiveSegmentId] = useState<number | null>(null);
  const [isSwapMode, setIsSwapMode] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [draggedWord, setDraggedWord] = useState<{ segmentId: number; wordIndex: number } | null>(null);
  const [dragOverWord, setDragOverWord] = useState<{ segmentId: number; wordIndex: number } | null>(null);
  const [hoveredWord, setHoveredWord] = useState<{ segmentId: number; wordIndex: number } | null>(null);
  const [hoveredSegmentId, setHoveredSegmentId] = useState<number | null>(null);
  const [selectionStart, setSelectionStart] = useState<{ segmentId: number; wordIndex: number } | null>(null);

  // Find the currently playing word based on timeline position
  const activeTimelineWord = useMemo(() => {
    for (const segment of segments) {
      for (let wordIndex = 0; wordIndex < segment.words.length; wordIndex++) {
        const word = segment.words[wordIndex];
        if (currentTime >= word.start && currentTime < word.end) {
          return { segmentId: segment.id, wordIndex };
        }
      }
    }
    return null;
  }, [segments, currentTime]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Backspace") {
      e.preventDefault();

      // Delete multiple words if selected
      if (selectedWords.length > 0) {
        // Group selected words by segment
        const wordsBySegment = new Map<number, Set<number>>();
        for (const sw of selectedWords) {
          if (!wordsBySegment.has(sw.segmentId)) {
            wordsBySegment.set(sw.segmentId, new Set());
          }
          wordsBySegment.get(sw.segmentId)!.add(sw.wordIndex);
        }

        // Remove selected words from their segments
        let newSegments = segments.map(segment => {
          const indicesToRemove = wordsBySegment.get(segment.id);
          if (indicesToRemove && indicesToRemove.size > 0) {
            const remainingWords = segment.words.filter((_, idx) => !indicesToRemove.has(idx));
            if (remainingWords.length === 0) {
              return null; // Mark for removal
            }
            return {
              ...segment,
              words: remainingWords,
              text: remainingWords.map(w => w.text).join(" "),
              startTime: remainingWords[0].start,
              endTime: remainingWords[remainingWords.length - 1].end,
            };
          }
          return segment;
        }).filter((seg): seg is Segment => seg !== null);

        // No merging after deletion
        setSegments(newSegments);
        setSelectedWords([]);
        setSelectedWord(null);
        setActiveSegmentId(null);
        return;
      }

      // Delete single word
      if (selectedWord) {
        const segmentIndex = segments.findIndex(seg => seg.id === selectedWord.segmentId);
        const segment = segments[segmentIndex];
        if (!segment) return;

        const newWords = [...segment.words];
        newWords.splice(selectedWord.wordIndex, 1);

        // Determine next word to select
        let nextSegmentId: number;
        let nextWordIndex: number;

        if (newWords.length > 0) {
          // Segment still has words, update it
          nextSegmentId = selectedWord.segmentId;
          nextWordIndex = Math.max(0, selectedWord.wordIndex - 1);

          const newText = newWords.map(w => w.text).join(" ");
          setSegments(segments.map(seg =>
            seg.id === selectedWord.segmentId ? { ...seg, words: newWords, text: newText } : seg
          ));

          setSelectedWord({ segmentId: nextSegmentId, wordIndex: nextWordIndex });
          setActiveSegmentId(nextSegmentId);
        } else {
          // Segment is now empty, remove it entirely
          const newSegments = segments.filter(seg => seg.id !== selectedWord.segmentId);

          // Determine next word to select
          if (segmentIndex > 0 && newSegments[segmentIndex - 1]) {
            const prevSegment = newSegments[segmentIndex - 1];
            nextSegmentId = prevSegment.id;
            nextWordIndex = prevSegment.words.length - 1;
            setSelectedWord({ segmentId: nextSegmentId, wordIndex: nextWordIndex });
            setActiveSegmentId(nextSegmentId);
          } else if (newSegments.length > 0 && newSegments[0]) {
            const nextSegment = newSegments[0];
            nextSegmentId = nextSegment.id;
            nextWordIndex = 0;
            setSelectedWord({ segmentId: nextSegmentId, wordIndex: nextWordIndex });
            setActiveSegmentId(nextSegmentId);
          } else {
            setSelectedWord(null);
            setActiveSegmentId(null);
          }

          setSegments(newSegments);
        }
      }
    }
  };

  const handleWordClick = (e: React.MouseEvent, segmentId: number, wordIndex: number) => {
    e.stopPropagation();

    // Seek to word's start time to sync with timeline
    const segment = segments.find(s => s.id === segmentId);
    if (segment && segment.words[wordIndex]) {
      seek(segment.words[wordIndex].start);
    }

    // Shift-click to select range across segments
    if (e.shiftKey && selectionStart) {
      // Build a flat list of all word positions
      const allWordPositions: Array<{ segmentId: number; wordIndex: number }> = [];
      for (const segment of segments) {
        for (let wIdx = 0; wIdx < segment.words.length; wIdx++) {
          allWordPositions.push({ segmentId: segment.id, wordIndex: wIdx });
        }
      }

      // Find the indices of start and end in the flat list
      const startIdx = allWordPositions.findIndex(
        pos => pos.segmentId === selectionStart.segmentId && pos.wordIndex === selectionStart.wordIndex
      );
      const endIdx = allWordPositions.findIndex(
        pos => pos.segmentId === segmentId && pos.wordIndex === wordIndex
      );

      if (startIdx !== -1 && endIdx !== -1) {
        // Get the range (inclusive on both ends)
        const rangeStart = Math.min(startIdx, endIdx);
        const rangeEnd = Math.max(startIdx, endIdx);
        const wordsInRange = allWordPositions.slice(rangeStart, rangeEnd + 1);
        setSelectedWords(wordsInRange);
      }

      setSelectedWord(null);
    } else {
      // Regular click
      setSelectedWord({ segmentId, wordIndex });
      setSelectionStart({ segmentId, wordIndex });
      setSelectedWords([]);
    }

    setActiveSegmentId(segmentId);
  };

  const handleWordDragStart = (_e: React.DragEvent, segmentId: number, wordIndex: number) => {
    // If there are multiple words selected and we're dragging one of them, drag all of them
    const isInSelection = selectedWords.some(w => w.segmentId === segmentId && w.wordIndex === wordIndex);

    if (isInSelection && selectedWords.length > 0) {
      // Dragging multiple words - don't set draggedWord
      setDraggedWord(null);
    } else {
      // Dragging single word
      setDraggedWord({ segmentId, wordIndex });
      setSelectedWords([]); // Clear multi-selection
    }
  };

  const handleWordDragOver = (e: React.DragEvent, segmentId: number, wordIndex: number) => {
    e.preventDefault();
    setDragOverWord({ segmentId, wordIndex });
  };

  const handleWordDragLeave = () => {
    setDragOverWord(null);
  };

  const handleMultiWordDrop = (targetSegmentId: number, targetWordIndex: number) => {
    if (selectedWords.length === 0) return;

    let newSegments = [...segments];
    let nextId = Math.max(...segments.map(s => s.id)) + 1;

    // Group selected words by their original segment to preserve segment boundaries
    const wordsByOriginalSegment = new Map<number, Array<{ word: Word; sourceSegment: Segment }>>();

    for (const selectedWord of selectedWords) {
      const seg = newSegments.find(s => s.id === selectedWord.segmentId);
      if (seg && seg.words[selectedWord.wordIndex]) {
        if (!wordsByOriginalSegment.has(seg.id)) {
          wordsByOriginalSegment.set(seg.id, []);
        }
        wordsByOriginalSegment.get(seg.id)!.push({
          word: seg.words[selectedWord.wordIndex],
          sourceSegment: seg,
        });
      }
    }

    // Group selected words by segment for efficient removal
    const wordsBySegment = new Map<number, number[]>();
    for (const sw of selectedWords) {
      if (!wordsBySegment.has(sw.segmentId)) {
        wordsBySegment.set(sw.segmentId, []);
      }
      wordsBySegment.get(sw.segmentId)!.push(sw.wordIndex);
    }

    // Sort indices for each segment
    for (const [segId, indices] of wordsBySegment.entries()) {
      indices.sort((a, b) => a - b);
      wordsBySegment.set(segId, indices);
    }

    // Remove selected words from their segments, splitting into separate segments
    for (let i = 0; i < newSegments.length; i++) {
      const segment = newSegments[i];
      const indicesToRemove = wordsBySegment.get(segment.id);

      if (indicesToRemove && indicesToRemove.length > 0) {
        // Split segment at each removed word boundary
        const replacements: Segment[] = [];
        let currentGroup: Word[] = [];

        for (let wIdx = 0; wIdx < segment.words.length; wIdx++) {
          if (indicesToRemove.includes(wIdx)) {
            // This word is being removed - save current group if any
            if (currentGroup.length > 0) {
              replacements.push({
                ...segment,
                id: wIdx === 0 ? segment.id : nextId++,
                words: currentGroup,
                text: currentGroup.map(w => w.text).join(" "),
                startTime: currentGroup[0].start,
                endTime: currentGroup[currentGroup.length - 1].end,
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
          replacements.push({
            ...segment,
            id: replacements.length === 0 ? segment.id : nextId++,
            words: currentGroup,
            text: currentGroup.map(w => w.text).join(" "),
            startTime: currentGroup[0].start,
            endTime: currentGroup[currentGroup.length - 1].end,
          });
        }

        // Replace the segment
        if (replacements.length === 0) {
          // Remove entire segment
          newSegments.splice(i, 1);
          i--;
        } else {
          newSegments.splice(i, 1, ...replacements);
          i += replacements.length - 1; // Adjust index for inserted segments
        }
      }
    }

    // Don't merge at source - only merge at destination

    // Find target location
    const targetSegIndex = newSegments.findIndex(s => s.id === targetSegmentId);
    if (targetSegIndex === -1) {
      setSelectedWords([]);
      setDragOverWord(null);
      return;
    }

    const targetSegment = newSegments[targetSegIndex];

    // Split target segment at drop position
    const targetBeforeWords = targetSegment.words.slice(0, targetWordIndex);
    const targetAfterWords = targetSegment.words.slice(targetWordIndex);

    const targetReplacements: Segment[] = [];

    // Add "before" segment if it has words
    if (targetBeforeWords.length > 0) {
      targetReplacements.push({
        ...targetSegment,
        id: targetSegment.id,
        words: targetBeforeWords,
        text: targetBeforeWords.map(w => w.text).join(" "),
        startTime: targetBeforeWords[0].start,
        endTime: targetBeforeWords[targetBeforeWords.length - 1].end,
      });
    }

    // Insert moved words grouped by their original segment
    // Iterate through segments in the order they appear in selectedWords
    const seenSegments = new Set<number>();
    for (const selectedWord of selectedWords) {
      const segId = selectedWord.segmentId;
      if (!seenSegments.has(segId)) {
        seenSegments.add(segId);
        const wordsFromThisSegment = wordsByOriginalSegment.get(segId)!;
        const words = wordsFromThisSegment.map(w => w.word);
        const sourceSegment = wordsFromThisSegment[0].sourceSegment;

        targetReplacements.push({
          ...sourceSegment,
          id: nextId++,
          words: words,
          text: words.map(w => w.text).join(" "),
          startTime: words[0].start,
          endTime: words[words.length - 1].end,
        });
      }
    }

    // Add "after" segment if it has words
    if (targetAfterWords.length > 0) {
      targetReplacements.push({
        ...targetSegment,
        id: nextId++,
        words: targetAfterWords,
        text: targetAfterWords.map(w => w.text).join(" "),
        startTime: targetAfterWords[0].start,
        endTime: targetAfterWords[targetAfterWords.length - 1].end,
      });
    }

    // Replace target segment - no merging
    newSegments.splice(targetSegIndex, 1, ...targetReplacements);

    setSegments(newSegments);
    setSelectedWords([]);
    setDragOverWord(null);
  };

  const handleWordDrop = (e: React.DragEvent, targetSegmentId: number, targetWordIndex: number) => {
    e.preventDefault();

    // Handle multi-word drag
    if (selectedWords.length > 0 && !draggedWord) {
      handleMultiWordDrop(targetSegmentId, targetWordIndex);
      return;
    }

    if (!draggedWord) return;

    // Don't do anything if dropping in same position
    if (draggedWord.segmentId === targetSegmentId && draggedWord.wordIndex === targetWordIndex) {
      setDraggedWord(null);
      setDragOverWord(null);
      return;
    }

    let newSegments = [...segments];
    let nextId = Math.max(...segments.map(s => s.id)) + 1;

    // Find source and target segments
    const sourceSegIndex = newSegments.findIndex(s => s.id === draggedWord.segmentId);
    const targetSegIndex = newSegments.findIndex(s => s.id === targetSegmentId);

    if (sourceSegIndex === -1 || targetSegIndex === -1) return;

    const sourceSegment = newSegments[sourceSegIndex];
    const targetSegment = newSegments[targetSegIndex];

    // Get the word being moved
    const wordToMove = sourceSegment.words[draggedWord.wordIndex];

    // Special case: moving within the same segment
    if (draggedWord.segmentId === targetSegmentId) {
      const words = [...sourceSegment.words];
      // Remove the word from its original position
      words.splice(draggedWord.wordIndex, 1);
      // Adjust target index if necessary
      const adjustedTargetIndex = draggedWord.wordIndex < targetWordIndex ? targetWordIndex - 1 : targetWordIndex;
      // Insert at new position
      words.splice(adjustedTargetIndex, 0, wordToMove);

      newSegments[sourceSegIndex] = {
        ...sourceSegment,
        words,
        text: words.map(w => w.text).join(" "),
        startTime: words[0].start,
        endTime: words[words.length - 1].end,
      };

      // Don't merge - keep segments as they are
      setSegments(newSegments);
      setSelectedWord({ segmentId: targetSegmentId, wordIndex: adjustedTargetIndex });
      setActiveSegmentId(targetSegmentId);
      setDraggedWord(null);
      setDragOverWord(null);
      return;
    }

    // Split source segment into segments (before moved word, after moved word)
    const sourceBeforeWords = sourceSegment.words.slice(0, draggedWord.wordIndex);
    const sourceAfterWords = sourceSegment.words.slice(draggedWord.wordIndex + 1);

    // Split target segment (before drop position, after drop position)
    const targetBeforeWords = targetSegment.words.slice(0, targetWordIndex);
    const targetAfterWords = targetSegment.words.slice(targetWordIndex);

    // Create new segments to replace the old ones
    const replacementSegments: Segment[] = [];
    let movedWordSegmentId: number | null = null;

    // Process in order based on which comes first
    const sourceFirst = sourceSegIndex < targetSegIndex;

    if (sourceFirst) {
      // Source segment splits
      if (sourceBeforeWords.length > 0) {
        replacementSegments.push({
          ...sourceSegment,
          id: nextId++,
          words: sourceBeforeWords,
          text: sourceBeforeWords.map(w => w.text).join(" "),
          startTime: sourceBeforeWords[0].start,
          endTime: sourceBeforeWords[sourceBeforeWords.length - 1].end,
        });
      }
      if (sourceAfterWords.length > 0) {
        replacementSegments.push({
          ...sourceSegment,
          id: nextId++,
          words: sourceAfterWords,
          text: sourceAfterWords.map(w => w.text).join(" "),
          startTime: sourceAfterWords[0].start,
          endTime: sourceAfterWords[sourceAfterWords.length - 1].end,
        });
      }

      // Keep segments between source and target
      for (let i = sourceSegIndex + 1; i < targetSegIndex; i++) {
        replacementSegments.push(newSegments[i]);
      }

      // Target segment splits
      if (targetBeforeWords.length > 0) {
        replacementSegments.push({
          ...targetSegment,
          id: nextId++,
          words: targetBeforeWords,
          text: targetBeforeWords.map(w => w.text).join(" "),
          startTime: targetBeforeWords[0].start,
          endTime: targetBeforeWords[targetBeforeWords.length - 1].end,
        });
      }
      // Moved word as its own segment
      movedWordSegmentId = nextId;
      replacementSegments.push({
        ...sourceSegment,
        id: nextId++,
        words: [wordToMove],
        text: wordToMove.text,
        startTime: wordToMove.start,
        endTime: wordToMove.end,
      });
      if (targetAfterWords.length > 0) {
        replacementSegments.push({
          ...targetSegment,
          id: nextId++,
          words: targetAfterWords,
          text: targetAfterWords.map(w => w.text).join(" "),
          startTime: targetAfterWords[0].start,
          endTime: targetAfterWords[targetAfterWords.length - 1].end,
        });
      }

      // Remove old segments and insert new ones
      newSegments.splice(sourceSegIndex, targetSegIndex - sourceSegIndex + 1, ...replacementSegments);
    } else {
      // Target comes before source
      // Target segment splits
      if (targetBeforeWords.length > 0) {
        replacementSegments.push({
          ...targetSegment,
          id: nextId++,
          words: targetBeforeWords,
          text: targetBeforeWords.map(w => w.text).join(" "),
          startTime: targetBeforeWords[0].start,
          endTime: targetBeforeWords[targetBeforeWords.length - 1].end,
        });
      }
      // Moved word as its own segment
      movedWordSegmentId = nextId;
      replacementSegments.push({
        ...sourceSegment,
        id: nextId++,
        words: [wordToMove],
        text: wordToMove.text,
        startTime: wordToMove.start,
        endTime: wordToMove.end,
      });
      if (targetAfterWords.length > 0) {
        replacementSegments.push({
          ...targetSegment,
          id: nextId++,
          words: targetAfterWords,
          text: targetAfterWords.map(w => w.text).join(" "),
          startTime: targetAfterWords[0].start,
          endTime: targetAfterWords[targetAfterWords.length - 1].end,
        });
      }

      // Keep segments between target and source
      for (let i = targetSegIndex + 1; i < sourceSegIndex; i++) {
        replacementSegments.push(newSegments[i]);
      }

      // Source segment splits
      if (sourceBeforeWords.length > 0) {
        replacementSegments.push({
          ...sourceSegment,
          id: nextId++,
          words: sourceBeforeWords,
          text: sourceBeforeWords.map(w => w.text).join(" "),
          startTime: sourceBeforeWords[0].start,
          endTime: sourceBeforeWords[sourceBeforeWords.length - 1].end,
        });
      }
      if (sourceAfterWords.length > 0) {
        replacementSegments.push({
          ...sourceSegment,
          id: nextId++,
          words: sourceAfterWords,
          text: sourceAfterWords.map(w => w.text).join(" "),
          startTime: sourceAfterWords[0].start,
          endTime: sourceAfterWords[sourceAfterWords.length - 1].end,
        });
      }

      // Remove old segments and insert new ones
      newSegments.splice(targetSegIndex, sourceSegIndex - targetSegIndex + 1, ...replacementSegments);
    }

    // No merging for single word drops
    setSegments(newSegments);

    // Select the moved word in its new segment
    if (movedWordSegmentId !== null) {
      setSelectedWord({ segmentId: movedWordSegmentId, wordIndex: 0 });
      setActiveSegmentId(movedWordSegmentId);
    }

    setDraggedWord(null);
    setDragOverWord(null);
  };

  const handleWordDragEnd = () => {
    setDraggedWord(null);
    setDragOverWord(null);
    // Don't clear selectedWords here - let the drop handler do it
  };

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    setDragOverIndex(index);
  };

  const handleDragLeave = () => {
    setDragOverIndex(null);
  };

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === dropIndex) return;

    const newSegments = [...segments];
    const [draggedItem] = newSegments.splice(draggedIndex, 1);
    newSegments.splice(dropIndex, 0, draggedItem);

    setSegments(newSegments);
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  // Continuous flow view (word mode)
  const renderContinuousFlow = () => {
    return (
      <div
        className="text-xl font-semibold leading-relaxed"
        onKeyDown={handleKeyDown}
        tabIndex={0}
      >
        {segments.map((segment) => {
          if (segment.type === "silence") {
            return (
              <span
                key={segment.id}
                className="text-xs italic text-gray-500"
              >
                [silence]{" "}
              </span>
            );
          }

          return (
            <span key={segment.id}>
              {segment.words.map((word, wordIndex) => {
                const isSelected = selectedWord?.segmentId === segment.id && selectedWord?.wordIndex === wordIndex;
                const isHoveredWord = hoveredWord?.segmentId === segment.id && hoveredWord?.wordIndex === wordIndex;
                const isHoveredSegment = hoveredSegmentId === segment.id;
                const isActiveSegment = activeSegmentId === segment.id;
                const isDraggedWord = draggedWord?.segmentId === segment.id && draggedWord?.wordIndex === wordIndex;
                const isDropTarget = dragOverWord?.segmentId === segment.id && dragOverWord?.wordIndex === wordIndex;
                const isInSelectedWords = selectedWords.some(sw => sw.segmentId === segment.id && sw.wordIndex === wordIndex);
                const isPlayingWord = activeTimelineWord?.segmentId === segment.id && activeTimelineWord?.wordIndex === wordIndex;

                return (
                  <span key={`${segment.id}-${wordIndex}`}>
                    <span
                      draggable
                      onDragStart={(e) => handleWordDragStart(e, segment.id, wordIndex)}
                      onDragOver={(e) => handleWordDragOver(e, segment.id, wordIndex)}
                      onDragLeave={handleWordDragLeave}
                      onDrop={(e) => handleWordDrop(e, segment.id, wordIndex)}
                      onDragEnd={handleWordDragEnd}
                      onClick={(e) => handleWordClick(e, segment.id, wordIndex)}
                      onMouseEnter={() => {
                        setHoveredSegmentId(segment.id);
                        setHoveredWord({ segmentId: segment.id, wordIndex });
                      }}
                      onMouseLeave={() => {
                        setHoveredSegmentId(null);
                        setHoveredWord(null);
                      }}
                      className={`
                        transition-all duration-150 cursor-pointer
                        ${isPlayingWord ? 'text-white bg-blue-500/20 px-0.5 rounded' : isHoveredSegment || isActiveSegment ? 'text-white' : 'text-gray-600'}
                        ${isSelected || isHoveredWord ? 'underline decoration-2 underline-offset-4' : ''}
                        ${isDraggedWord || isInSelectedWords ? 'opacity-50' : ''}
                        ${isDropTarget ? 'border-l-2 border-blue-500 pl-1' : ''}
                        ${isInSelectedWords ? 'bg-blue-600/40 px-1 rounded' : ''}
                      `}
                    >
                      {word.text}
                    </span>
                    {" "}
                  </span>
                );
              })}
            </span>
          );
        })}
      </div>
    );
  };

  // Segments mode view
  const renderSegmentsMode = () => {
    return (
      <div className="space-y-2">
        {segments.map((segment, index) => {
          const isActiveSegment = activeSegmentId === segment.id;

          return (
            <div
              key={segment.id}
              className={`
                flex items-center gap-3 group transition-all duration-200
                ${draggedIndex === index ? 'opacity-50' : 'opacity-100'}
                ${dragOverIndex === index && draggedIndex !== index ? 'border-t-2 border-blue-500 pt-2' : ''}
              `}
              onDragOver={(e) => handleDragOver(e, index)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, index)}
            >
              {/* Drag Handle */}
              <div
                draggable
                onDragStart={() => handleDragStart(index)}
                onDragEnd={handleDragEnd}
                className="cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  className="text-gray-500"
                >
                  <circle cx="7" cy="5" r="1.5" />
                  <circle cx="13" cy="5" r="1.5" />
                  <circle cx="7" cy="10" r="1.5" />
                  <circle cx="13" cy="10" r="1.5" />
                  <circle cx="7" cy="15" r="1.5" />
                  <circle cx="13" cy="15" r="1.5" />
                </svg>
              </div>

              {/* Text Content */}
              <div className="flex-1 cursor-pointer">
                <p className={`
                  text-xl font-semibold leading-tight transition-colors duration-200
                  ${isActiveSegment ? 'text-white' : 'text-gray-600 hover:text-white'}
                `}>
                  {segment.type === "silence" ? (
                    <span className="text-xs italic">[silence]</span>
                  ) : (
                    segment.words.map((word, wordIndex) => {
                      const isSelected = selectedWord?.segmentId === segment.id && selectedWord?.wordIndex === wordIndex;
                      const isHoveredWord = hoveredWord?.segmentId === segment.id && hoveredWord?.wordIndex === wordIndex;
                      const isInSelectedWords = selectedWords.some(sw => sw.segmentId === segment.id && sw.wordIndex === wordIndex);
                      const isDraggedWord = draggedWord?.segmentId === segment.id && draggedWord?.wordIndex === wordIndex;
                      const isDropTarget = dragOverWord?.segmentId === segment.id && dragOverWord?.wordIndex === wordIndex;
                      const isPlayingWord = activeTimelineWord?.segmentId === segment.id && activeTimelineWord?.wordIndex === wordIndex;

                      return (
                        <span key={`${segment.id}-${wordIndex}`}>
                          <span
                            draggable
                            onDragStart={(e) => handleWordDragStart(e, segment.id, wordIndex)}
                            onDragOver={(e) => handleWordDragOver(e, segment.id, wordIndex)}
                            onDragLeave={handleWordDragLeave}
                            onDrop={(e) => handleWordDrop(e, segment.id, wordIndex)}
                            onDragEnd={handleWordDragEnd}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleWordClick(e, segment.id, wordIndex);
                            }}
                            onMouseEnter={() => {
                              setHoveredSegmentId(segment.id);
                              setHoveredWord({ segmentId: segment.id, wordIndex });
                            }}
                            onMouseLeave={() => {
                              setHoveredSegmentId(null);
                              setHoveredWord(null);
                            }}
                            className={`
                              transition-all duration-150 cursor-pointer
                              ${isPlayingWord ? 'text-white bg-blue-500/20 px-0.5 rounded' : ''}
                              ${isSelected || isHoveredWord ? 'underline decoration-2 underline-offset-4' : ''}
                              ${isInSelectedWords ? 'bg-blue-600/40 px-1 rounded' : ''}
                              ${isDraggedWord || isInSelectedWords ? 'opacity-50' : ''}
                              ${isDropTarget ? 'border-l-2 border-blue-500 pl-1' : ''}
                            `}
                          >
                            {word.text}
                          </span>
                          {" "}
                        </span>
                      );
                    })
                  )}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <aside className="w-96 bg-black overflow-y-auto h-screen flex flex-col">
      {/* Header with toggle */}
      <div className="p-6 border-b border-gray-800 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-white">Transcript</h2>
        <button
          onClick={() => setIsSwapMode(!isSwapMode)}
          className={`
            px-3 py-1.5 rounded text-xs font-medium transition-all
            ${isSwapMode
              ? 'bg-blue-600 text-white'
              : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
            }
          `}
        >
          {isSwapMode ? 'Word Mode' : 'Segments Mode'}
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 p-8">
        {isSwapMode ? renderSegmentsMode() : renderContinuousFlow()}
      </div>
    </aside>
  );
}
