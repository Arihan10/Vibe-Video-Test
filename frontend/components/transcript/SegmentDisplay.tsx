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
  const [activeSegmentId, setActiveSegmentId] = useState<number | null>(null);
  const [isSwapMode, setIsSwapMode] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [draggedWord, setDraggedWord] = useState<{ segmentId: number; wordIndex: number } | null>(null);
  const [dragOverWord, setDragOverWord] = useState<{ segmentId: number; wordIndex: number } | null>(null);
  const [hoveredWord, setHoveredWord] = useState<{ segmentId: number; wordIndex: number } | null>(null);
  const [hoveredSegmentId, setHoveredSegmentId] = useState<number | null>(null);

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
    if (e.key === "Backspace" && selectedWord) {
      e.preventDefault();

      const segmentIndex = segments.findIndex(seg => seg.id === selectedWord.segmentId);
      const segment = segments[segmentIndex];
      if (!segment) return;

      const newWords = [...segment.words];
      newWords.splice(selectedWord.wordIndex, 1);

      // Determine next word to select
      let nextSegmentId: number;
      let nextWordIndex: number;

      if (newWords.length > 0) {
        nextSegmentId = selectedWord.segmentId;
        nextWordIndex = Math.max(0, selectedWord.wordIndex - 1);
      } else if (segmentIndex > 0) {
        const prevSegment = segments[segmentIndex - 1];
        nextSegmentId = prevSegment.id;
        nextWordIndex = prevSegment.words.length - 1;
      } else {
        setSelectedWord(null);
        setActiveSegmentId(null);
        setSegments(segments.map(seg =>
          seg.id === selectedWord.segmentId ? { ...seg, words: [], text: "" } : seg
        ));
        return;
      }

      const newText = newWords.map(w => w.text).join(" ");
      setSegments(segments.map(seg =>
        seg.id === selectedWord.segmentId ? { ...seg, words: newWords, text: newText } : seg
      ));

      setSelectedWord({ segmentId: nextSegmentId, wordIndex: nextWordIndex });
      setActiveSegmentId(nextSegmentId);
    }
  };

  const handleWordClick = (e: React.MouseEvent, segmentId: number, wordIndex: number) => {
    e.stopPropagation();
    setSelectedWord({ segmentId, wordIndex });
    setActiveSegmentId(segmentId);
    
    // Seek to word's start time to sync with timeline
    const segment = segments.find(s => s.id === segmentId);
    if (segment && segment.words[wordIndex]) {
      seek(segment.words[wordIndex].start);
    }
  };

  const handleWordDragStart = (_e: React.DragEvent, segmentId: number, wordIndex: number) => {
    setDraggedWord({ segmentId, wordIndex });
  };

  const handleWordDragOver = (e: React.DragEvent, segmentId: number, wordIndex: number) => {
    e.preventDefault();
    setDragOverWord({ segmentId, wordIndex });
  };

  const handleWordDragLeave = () => {
    setDragOverWord(null);
  };

  const handleWordDrop = (e: React.DragEvent, targetSegmentId: number, targetWordIndex: number) => {
    e.preventDefault();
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
          text: sourceBeforeWords.map(w => w.text).join(" ")
        });
      }
      if (sourceAfterWords.length > 0) {
        replacementSegments.push({
          ...sourceSegment,
          id: nextId++,
          words: sourceAfterWords,
          text: sourceAfterWords.map(w => w.text).join(" ")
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
          text: targetBeforeWords.map(w => w.text).join(" ")
        });
      }
      // Moved word as its own segment
      movedWordSegmentId = nextId;
      replacementSegments.push({
        ...sourceSegment,
        id: nextId++,
        words: [wordToMove],
        text: wordToMove.text
      });
      if (targetAfterWords.length > 0) {
        replacementSegments.push({
          ...targetSegment,
          id: nextId++,
          words: targetAfterWords,
          text: targetAfterWords.map(w => w.text).join(" ")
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
          text: targetBeforeWords.map(w => w.text).join(" ")
        });
      }
      // Moved word as its own segment
      movedWordSegmentId = nextId;
      replacementSegments.push({
        ...sourceSegment,
        id: nextId++,
        words: [wordToMove],
        text: wordToMove.text
      });
      if (targetAfterWords.length > 0) {
        replacementSegments.push({
          ...targetSegment,
          id: nextId++,
          words: targetAfterWords,
          text: targetAfterWords.map(w => w.text).join(" ")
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
          text: sourceBeforeWords.map(w => w.text).join(" ")
        });
      }
      if (sourceAfterWords.length > 0) {
        replacementSegments.push({
          ...sourceSegment,
          id: nextId++,
          words: sourceAfterWords,
          text: sourceAfterWords.map(w => w.text).join(" ")
        });
      }

      // Remove old segments and insert new ones
      newSegments.splice(targetSegIndex, sourceSegIndex - targetSegIndex + 1, ...replacementSegments);
    }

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
                        ${isDraggedWord ? 'opacity-50' : ''}
                        ${isDropTarget ? 'border-l-2 border-blue-500 pl-1' : ''}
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
                      const isPlayingWord = activeTimelineWord?.segmentId === segment.id && activeTimelineWord?.wordIndex === wordIndex;

                      return (
                        <span key={`${segment.id}-${wordIndex}`}>
                          <span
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
