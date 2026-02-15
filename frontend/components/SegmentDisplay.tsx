"use client";

import { useState, useMemo } from "react";
import { usePlayer } from "@/contexts/PlayerContext";
import { useEditorStore, type EditorState } from "@/stores/editorStore";

export default function SegmentDisplay() {
  const { currentTime, seek } = usePlayer();

  // Get state from Zustand store (READ-ONLY for now)
  const segments = useEditorStore((state: EditorState) => state.segments);

  const [selectedWord, setSelectedWord] = useState<{ segmentId: string; wordIndex: number } | null>(null);
  const [hoveredWord, setHoveredWord] = useState<{ segmentId: string; wordIndex: number } | null>(null);
  const [hoveredSegmentId, setHoveredSegmentId] = useState<string | null>(null);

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

  // Handle word click - seek to word's start time
  const handleWordClick = (e: React.MouseEvent, segmentId: string, wordIndex: number) => {
    e.stopPropagation();

    const segment = segments.find(s => s.id === segmentId);
    if (segment && segment.words[wordIndex]) {
      seek(segment.words[wordIndex].start);
      setSelectedWord({ segmentId, wordIndex });
    }
  };

  // Continuous flow view (READ-ONLY)
  const renderContinuousFlow = () => {
    return (
      <div className="text-xl font-semibold leading-relaxed" tabIndex={0}>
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
                        transition-all duration-150 cursor-pointer
                        ${isPlayingWord ? 'text-white bg-blue-500/20 px-0.5 rounded' : isHoveredSegment ? 'text-white' : 'text-gray-600'}
                        ${isSelected || isHoveredWord ? 'underline decoration-2 underline-offset-4' : ''}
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
    <aside className="w-96 bg-black overflow-y-auto h-screen flex flex-col">
      {/* Header */}
      <div className="p-6 border-b border-gray-800 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-white">Transcript</h2>
        <div className="text-xs text-gray-500">
          {segments.length} segments
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 p-8">
        {renderContinuousFlow()}
      </div>
    </aside>
  );
}