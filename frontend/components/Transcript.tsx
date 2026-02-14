"use client";

import { useState, useMemo, useEffect } from "react";
import { usePlayer } from "@/contexts/PlayerContext";
import { useTranscript, type Segment } from "@/contexts/TranscriptContext";

export default function SegmentDisplay() {
  const { currentTime, seek } = usePlayer();
  const { segmentsById, segmentOrder, deleteWord, moveWord, reorderSegments } = useTranscript();

  // Derive segments array from context
  const segments = useMemo(
    () => segmentOrder.map(id => segmentsById[id]),
    [segmentOrder, segmentsById]
  );

  const [selectedWord, setSelectedWord] = useState<{ segmentId: string; wordIndex: number } | null>(null);
  const [selectedWords, setSelectedWords] = useState<Array<{ segmentId: string; wordIndex: number }>>([]);
  const [activeSegmentId, setActiveSegmentId] = useState<string | null>(null);
  const [isSwapMode, setIsSwapMode] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [draggedWord, setDraggedWord] = useState<{ segmentId: string; wordIndex: number } | null>(null);
  const [dragOverWord, setDragOverWord] = useState<{ segmentId: string; wordIndex: number } | null>(null);
  const [hoveredWord, setHoveredWord] = useState<{ segmentId: string; wordIndex: number } | null>(null);
  const [hoveredSegmentId, setHoveredSegmentId] = useState<string | null>(null);
  const [selectionStart, setSelectionStart] = useState<{ segmentId: string; wordIndex: number } | null>(null);

  // React to transcript changes - reset selections if segment no longer exists
  useEffect(() => {
    if (selectedWord && !segmentsById[selectedWord.segmentId]) {
      setSelectedWord(null);
      setActiveSegmentId(null);
    }
    if (selectedWords.length > 0) {
      setSelectedWords(prev => prev.filter(sw => segmentsById[sw.segmentId]));
    }
  }, [segmentsById, selectedWord, selectedWords.length]);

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
        deleteMultipleWords(selectedWords);
        setSelectedWords([]);
        setSelectedWord(null);
        setActiveSegmentId(null);
        return;
      }

      // Delete single word
      if (selectedWord) {
        const segment = segmentsById[selectedWord.segmentId];
        if (!segment) return;

        // Delete the word using context action
        deleteWord(selectedWord.segmentId, selectedWord.wordIndex);

        // Determine next word to select
        const segmentIndex = segmentOrder.indexOf(selectedWord.segmentId);
        const updatedSegment = { ...segment, words: segment.words.filter((_, i) => i !== selectedWord.wordIndex) };

        let nextSegmentId: string;
        let nextWordIndex: number;

        if (updatedSegment.words.length > 0) {
          nextSegmentId = selectedWord.segmentId;
          nextWordIndex = Math.max(0, selectedWord.wordIndex - 1);
        } else if (segmentIndex > 0) {
          const prevSegmentId = segmentOrder[segmentIndex - 1];
          const prevSegment = segmentsById[prevSegmentId];
          nextSegmentId = prevSegmentId;
          nextWordIndex = prevSegment.words.length - 1;
        } else if (segmentOrder.length > 1) {
          // Check if there's a next segment after deletion
          const nextSegmentId = segmentOrder[segmentIndex + 1];
          if (nextSegmentId && segmentsById[nextSegmentId]) {
            setSelectedWord({ segmentId: nextSegmentId, wordIndex: 0 });
            setActiveSegmentId(nextSegmentId);
            return;
          } else {
            setSelectedWord(null);
            setActiveSegmentId(null);
            return;
          }
        } else {
          setSelectedWord(null);
          setActiveSegmentId(null);
          return;
        }

        setSelectedWord({ segmentId: nextSegmentId, wordIndex: nextWordIndex });
        setActiveSegmentId(nextSegmentId);
      }
    }
  };

  const handleWordClick = (e: React.MouseEvent, segmentId: string, wordIndex: number) => {
    e.stopPropagation();

    // Seek to word's start time to sync with timeline
    const segment = segmentsById[segmentId];
    if (segment && segment.words[wordIndex]) {
      seek(segment.words[wordIndex].start);
    }

    // Shift-click to select range across segments
    if (e.shiftKey && selectionStart) {
      // Build a flat list of all word positions
      const allWordPositions: Array<{ segmentId: string; wordIndex: number }> = [];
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

  const handleWordDragStart = (_e: React.DragEvent, segmentId: string, wordIndex: number) => {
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

  const handleWordDragOver = (e: React.DragEvent, segmentId: string, wordIndex: number) => {
    e.preventDefault();
    setDragOverWord({ segmentId, wordIndex });
  };

  const handleWordDragLeave = () => {
    setDragOverWord(null);
  };

  const handleMultiWordDrop = (targetSegmentId: string, targetWordIndex: number) => {
    // TODO: Implement multi-word drop with context actions
    // For now, multi-word drag/drop is disabled
    console.warn('Multi-word drop not yet implemented with TranscriptContext');
    setSelectedWords([]);
    return;

    // LEGACY CODE BELOW - needs refactoring to use context
    /*
    if (selectedWords.length === 0) return;

    let newSegments = [...segments];
    let nextId = Math.max(...Object.keys(segmentsById).map(k => parseInt(k.split('-')[1]) || 0)) + 1;

    // Group selected words by their original segment to preserve segment boundaries
    const wordsByOriginalSegment = new Map<string, Array<{ word: Word; sourceSegment: Segment }>>();

    for (const selectedWord of selectedWords) {
      const seg = segmentsById[selectedWord.segmentId];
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
    const wordsBySegment = new Map<string, number[]>();
    for (const sw of selectedWords) {
      if (!wordsBySegment.has(sw.segmentId)) {
        wordsBySegment.set(sw.segmentId, []);
      }
      wordsBySegment.get(sw.segmentId)!.push(sw.wordIndex);
    }
    */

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

  const handleWordDrop = (e: React.DragEvent, targetSegmentId: string, targetWordIndex: number) => {
    e.preventDefault();

    // Handle multi-word drag
    if (selectedWords.length > 0 && !draggedWord) {
      handleMultiWordDrop(targetSegmentId, targetWordIndex);
      return;
    }

    if (!draggedWord) return;

    // Use context action to move the word
    moveWord(draggedWord.segmentId, draggedWord.wordIndex, targetSegmentId, targetWordIndex);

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

    const newOrder = [...segmentOrder];
    const [draggedId] = newOrder.splice(draggedIndex, 1);
    newOrder.splice(dropIndex, 0, draggedId);

    reorderSegments(newOrder);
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
