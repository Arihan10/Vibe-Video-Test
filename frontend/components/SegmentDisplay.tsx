"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { usePlayer } from "@/contexts/PlayerContext";
import { useEditorStore, type EditorState } from "@/stores/editorStore";

type ViewMode = 'continuous' | 'segment';

// Extract filename without extension from a path
function getFilenameWithoutExtension(path: string): string {
  const filename = path.split('/').pop() || path;
  return filename.replace(/\.[^/.]+$/, ''); // Remove extension
}

export default function SegmentDisplay() {
  const { currentTime, seek } = usePlayer();

  // Get state from Zustand store (READ-ONLY for now)
  const allSegments = useEditorStore((state: EditorState) => state.segments);

  // Filter out b-roll segments (they have empty text/words)
  const segments = useMemo(
    () => allSegments.filter(seg => seg.text && seg.words && seg.words.length > 0),
    [allSegments]
  );

  const [selectedWord, setSelectedWord] = useState<{ segmentId: string; wordIndex: number } | null>(null);
  const [hoveredWord, setHoveredWord] = useState<{ segmentId: string; wordIndex: number } | null>(null);
  const [hoveredSegmentId, setHoveredSegmentId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('segment'); // Default to segment mode

  const contentRef = useRef<HTMLDivElement>(null);
  const activeSegmentRef = useRef<HTMLDivElement>(null);

  // Find the currently playing word and segment based on timeline position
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

  const activeSegmentId = useMemo(() => {
    for (const segment of segments) {
      if (currentTime >= segment.timelineStart && currentTime < segment.timelineEnd) {
        return segment.id;
      }
    }
    return null;
  }, [segments, currentTime]);

  // Auto-scroll to active segment
  useEffect(() => {
    if (activeSegmentRef.current && contentRef.current) {
      const segmentElement = activeSegmentRef.current;
      const containerElement = contentRef.current;

      const segmentRect = segmentElement.getBoundingClientRect();
      const containerRect = containerElement.getBoundingClientRect();

      // Check if segment is out of view
      if (segmentRect.top < containerRect.top + 100 || segmentRect.bottom > containerRect.bottom - 100) {
        segmentElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [activeSegmentId]);

  // Handle word click - seek to word's start time
  const handleWordClick = (e: React.MouseEvent, segmentId: string, wordIndex: number) => {
    e.stopPropagation();

    const segment = segments.find(s => s.id === segmentId);
    if (segment && segment.words[wordIndex]) {
      seek(segment.words[wordIndex].start);
      setSelectedWord({ segmentId, wordIndex });
    }
  };

  // Handle segment click - seek to segment's start time
  const handleSegmentClick = (segmentId: string) => {
    const segment = segments.find(s => s.id === segmentId);
    if (segment) {
      seek(segment.timelineStart);
    }
  };

  // Segment mode view - shows clips as separate blocks
  const renderSegmentMode = () => {
    return (
      <div className="space-y-2" tabIndex={0}>
        {segments.map((segment) => {
          const isActiveSegment = activeSegmentId === segment.id;
          const isHoveredSegment = hoveredSegmentId === segment.id;

          return (
            <div
              key={segment.id}
              ref={isActiveSegment ? activeSegmentRef : null}
              onClick={() => handleSegmentClick(segment.id)}
              onMouseEnter={() => setHoveredSegmentId(segment.id)}
              onMouseLeave={() => setHoveredSegmentId(null)}
              className={`
                p-4 rounded-lg border transition-all duration-200 cursor-pointer
                ${isActiveSegment
                  ? 'border-blue-500 bg-blue-500/10 shadow-lg shadow-blue-500/20'
                  : isHoveredSegment
                    ? 'border-gray-600 bg-gray-800/50'
                    : 'border-gray-800 bg-gray-900/30 hover:bg-gray-900/50'
                }
              `}
            >
              {/* Segment header */}
              <div className="flex items-center justify-between mb-3 text-xs">
                <span className={`font-medium ${isActiveSegment ? 'text-blue-400' : 'text-gray-500'}`}>
                  {getFilenameWithoutExtension(segment.sourceVideo)}
                </span>
                <span className="text-gray-600">
                  {segment.timelineStart?.toFixed(1)}s - {segment.timelineEnd?.toFixed(1)}s
                </span>
              </div>

              {/* Segment words */}
              <div className="text-base leading-relaxed">
                {segment.words.map((word, wordIndex) => {
                  const isSelected = selectedWord?.segmentId === segment.id && selectedWord?.wordIndex === wordIndex;
                  const isHoveredWord = hoveredWord?.segmentId === segment.id && hoveredWord?.wordIndex === wordIndex;
                  const isPlayingWord = activeTimelineWord?.segmentId === segment.id && activeTimelineWord?.wordIndex === wordIndex;

                  return (
                    <span key={`${segment.id}-${wordIndex}`}>
                      <span
                        onClick={(e) => handleWordClick(e, segment.id, wordIndex)}
                        onMouseEnter={(e) => {
                          e.stopPropagation();
                          setHoveredWord({ segmentId: segment.id, wordIndex });
                        }}
                        onMouseLeave={(e) => {
                          e.stopPropagation();
                          setHoveredWord(null);
                        }}
                        className={`
                          transition-all duration-150 cursor-pointer rounded px-0.5
                          ${isPlayingWord
                            ? 'text-white bg-blue-500/30 font-semibold underline decoration-blue-400 decoration-2 underline-offset-4'
                            : isActiveSegment
                              ? 'text-gray-200'
                              : 'text-gray-500'
                          }
                          ${(isSelected || isHoveredWord) && !isPlayingWord ? 'underline decoration-gray-400 decoration-2 underline-offset-4' : ''}
                          ${isHoveredWord && !isPlayingWord ? 'bg-gray-700/50' : ''}
                        `}
                      >
                        {word.text}
                      </span>
                      {" "}
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // Continuous flow view (READ-ONLY)
  const renderContinuousFlow = () => {
    return (
      <div className="text-lg leading-relaxed" tabIndex={0}>
        {segments.map((segment) => {
          return (
            <span key={segment.id}>
              {segment.words.map((word, wordIndex) => {
                const isSelected = selectedWord?.segmentId === segment.id && selectedWord?.wordIndex === wordIndex;
                const isHoveredWord = hoveredWord?.segmentId === segment.id && hoveredWord?.wordIndex === wordIndex;
                const isHoveredSegment = hoveredSegmentId === segment.id;
                const isPlayingWord = activeTimelineWord?.segmentId === segment.id && activeTimelineWord?.wordIndex === wordIndex;

                return (
                  <span key={`${segment.id}-${wordIndex}`}>
                    <span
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
                        transition-all duration-150 cursor-pointer px-0.5 rounded
                        ${isPlayingWord
                          ? 'text-white bg-blue-500/20 underline decoration-blue-400 decoration-2 underline-offset-4'
                          : isHoveredSegment
                            ? 'text-white'
                            : 'text-gray-600'
                        }
                        ${(isSelected || isHoveredWord) && !isPlayingWord ? 'underline decoration-gray-400 decoration-2 underline-offset-4' : ''}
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

  return (
    <aside className="w-96 bg-black overflow-hidden h-screen flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-gray-800 flex items-center justify-between flex-shrink-0">
        <h2 className="text-base font-semibold text-white">Transcript</h2>

        {/* View mode toggle */}
        <div className="flex items-center gap-1 bg-gray-900 rounded-lg p-1">
          <button
            onClick={() => setViewMode('segment')}
            className={`
              px-3 py-1 text-xs rounded-md transition-all
              ${viewMode === 'segment'
                ? 'bg-blue-500 text-white'
                : 'text-gray-400 hover:text-gray-300'
              }
            `}
          >
            Segments
          </button>
          <button
            onClick={() => setViewMode('continuous')}
            className={`
              px-3 py-1 text-xs rounded-md transition-all
              ${viewMode === 'continuous'
                ? 'bg-blue-500 text-white'
                : 'text-gray-400 hover:text-gray-300'
              }
            `}
          >
            Flow
          </button>
        </div>
      </div>

      {/* Content */}
      <div ref={contentRef} className="flex-1 overflow-y-auto p-4">
        {viewMode === 'segment' ? renderSegmentMode() : renderContinuousFlow()}
      </div>
    </aside>
  );
}
