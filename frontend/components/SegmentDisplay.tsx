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

// Thumbnail component for video segments
function SegmentThumbnail({
  videoSrc,
  startTime,
  segmentId,
  allSegments
}: {
  videoSrc: string;
  startTime: number;
  segmentId: string;
  allSegments: any[];
}) {
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Find the segment and check if there's a b-roll that starts at or near the beginning
  const segment = allSegments.find(s => s.id === segmentId);
  const brollAtStart = allSegments.find(s =>
    s.parentSegmentId === segmentId &&
    s.offsetFromParent !== undefined &&
    s.offsetFromParent < 0.5 // B-roll starts within first 0.5 seconds
  );

  // Use b-roll if it exists at the start, otherwise use main segment
  const thumbnailVideoSrc = brollAtStart ? brollAtStart.sourceVideo : videoSrc;
  const thumbnailStartTime = brollAtStart ? brollAtStart.sourceStart : startTime;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleLoadedData = () => {
      // Seek to the start time of the segment
      video.currentTime = thumbnailStartTime;
    };

    const handleSeeked = () => {
      // Create a canvas to capture the frame
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
        setThumbnailUrl(dataUrl);
      }
    };

    video.addEventListener('loadeddata', handleLoadedData);
    video.addEventListener('seeked', handleSeeked);

    return () => {
      video.removeEventListener('loadeddata', handleLoadedData);
      video.removeEventListener('seeked', handleSeeked);
    };
  }, [thumbnailStartTime, thumbnailVideoSrc]);

  return (
    <>
      {/* Hidden video element for thumbnail generation */}
      <video
        ref={videoRef}
        src={thumbnailVideoSrc}
        className="hidden"
        preload="metadata"
        muted
      />

      {/* Thumbnail display */}
      <div className="w-16 h-16 flex-shrink-0 bg-gray-900 rounded overflow-hidden relative">
        {thumbnailUrl ? (
          <img
            src={thumbnailUrl}
            alt="Segment thumbnail"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <svg className="w-6 h-6 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          </div>
        )}
        {/* B-roll indicator */}
        {brollAtStart && thumbnailUrl && (
          <div className="absolute bottom-1 right-1 bg-[#3a8ba5] rounded px-1 text-[8px] font-medium text-white">
            B
          </div>
        )}
      </div>
    </>
  );
}

export default function SegmentDisplay() {
  const { currentTime, seek } = usePlayer();

  // Get state and actions from Zustand store
  const allSegments = useEditorStore((state: EditorState) => state.segments);
  const reorderSegments = useEditorStore((state: EditorState) => state.reorderSegments);
  const moveMultipleWords = useEditorStore((state: EditorState) => state.moveMultipleWords);

  // Filter out b-roll segments (they have empty text/words)
  const segments = useMemo(() => {
    const filtered = allSegments.filter(seg => seg.text && seg.words && seg.words.length > 0);
    console.log('🔍 SegmentDisplay segments:', {
      totalSegments: allSegments.length,
      filteredSegments: filtered.length,
      firstSegment: filtered[0]
    });
    return filtered;
  }, [allSegments]);

  const [hoveredWord, setHoveredWord] = useState<{ segmentId: string; wordIndex: number } | null>(null);
  const [hoveredSegmentId, setHoveredSegmentId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('segment'); // Default to segment mode
  const [isUserScrolling, setIsUserScrolling] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [dropPosition, setDropPosition] = useState<'before' | 'after'>('after');

  // Multi-word selection state
  const [selectedWords, setSelectedWords] = useState<Array<{ segmentId: string; wordIndex: number }>>([]);
  const [selectionStart, setSelectionStart] = useState<{ segmentId: string; wordIndex: number } | null>(null);
  const [draggedWords, setDraggedWords] = useState<Array<{ segmentId: string; wordIndex: number }>>([]);
  const [dragOverWord, setDragOverWord] = useState<{ segmentId: string; wordIndex: number; position: 'before' | 'after' } | null>(null);

  const contentRef = useRef<HTMLDivElement>(null);
  const activeSegmentRef = useRef<HTMLDivElement>(null);
  const activeWordRef = useRef<HTMLSpanElement>(null);
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);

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
      if (currentTime >= segment.startTime && currentTime < segment.endTime) {
        return segment.id;
      }
    }
    return null;
  }, [segments, currentTime]);

  // Detect manual scrolling
  useEffect(() => {
    const containerElement = contentRef.current;
    if (!containerElement) return;

    const handleScroll = () => {
      // User is manually scrolling
      setIsUserScrolling(true);

      // Clear existing timeout
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }

      // After 2 seconds of no scrolling, re-enable auto-scroll
      scrollTimeoutRef.current = setTimeout(() => {
        setIsUserScrolling(false);
      }, 2000);
    };

    containerElement.addEventListener('scroll', handleScroll);
    return () => {
      containerElement.removeEventListener('scroll', handleScroll);
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, []);

  // Auto-scroll to active word or segment (only when user is not manually scrolling)
  useEffect(() => {
    if (!contentRef.current || isUserScrolling) return;

    const containerElement = contentRef.current;
    const containerRect = containerElement.getBoundingClientRect();

    // In segment mode, scroll to active segment
    if (viewMode === 'segment' && activeSegmentRef.current) {
      const segmentElement = activeSegmentRef.current;
      const segmentRect = segmentElement.getBoundingClientRect();

      // Check if segment is out of view
      if (segmentRect.top < containerRect.top + 80 || segmentRect.bottom > containerRect.bottom - 80) {
        segmentElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
    // In continuous mode, scroll to active word
    else if (viewMode === 'continuous' && activeWordRef.current) {
      const wordElement = activeWordRef.current;
      const wordRect = wordElement.getBoundingClientRect();

      // Check if word is out of view
      if (wordRect.top < containerRect.top + 80 || wordRect.bottom > containerRect.bottom - 80) {
        wordElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [activeSegmentId, activeTimelineWord, viewMode, isUserScrolling]);

  // Handle word click - seek to word's start time or multi-select with shift
  const handleWordClick = (e: React.MouseEvent, segmentId: string, wordIndex: number) => {
    e.stopPropagation();

    // Shift-click for range selection
    if (e.shiftKey && selectionStart) {
      // Build flat list of all words in order
      const allWordPositions: Array<{ segmentId: string; wordIndex: number }> = [];
      for (const segment of segments) {
        for (let wIdx = 0; wIdx < segment.words.length; wIdx++) {
          allWordPositions.push({ segmentId: segment.id, wordIndex: wIdx });
        }
      }

      // Find indices of start and end
      const startIdx = allWordPositions.findIndex(
        pos => pos.segmentId === selectionStart.segmentId && pos.wordIndex === selectionStart.wordIndex
      );
      const endIdx = allWordPositions.findIndex(
        pos => pos.segmentId === segmentId && pos.wordIndex === wordIndex
      );

      if (startIdx !== -1 && endIdx !== -1) {
        const rangeStart = Math.min(startIdx, endIdx);
        const rangeEnd = Math.max(startIdx, endIdx);
        const wordsInRange = allWordPositions.slice(rangeStart, rangeEnd + 1);
        setSelectedWords(wordsInRange);
      }
    } else {
      // Regular click - clear selection and seek
      setSelectedWords([]);
      setSelectionStart({ segmentId, wordIndex });

      const segment = segments.find(s => s.id === segmentId);
      if (segment && segment.words && segment.words[wordIndex]) {
        seek(segment.words[wordIndex].start);
      }
    }
  };

  // Handle segment click - seek to first word in segment
  const handleSegmentClick = (segmentId: string) => {
    const segment = segments.find(s => s.id === segmentId);
    if (segment && segment.words && segment.words.length > 0) {
      // Seek to the first word's start time
      seek(segment.words[0].start);
    }
  };

  // Segment drag handlers
  const handleSegmentDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleSegmentDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();

    // Determine if we're in the top or bottom half of the segment
    const target = e.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    const midpoint = rect.top + rect.height / 2;
    const position = e.clientY < midpoint ? 'before' : 'after';

    setDragOverIndex(index);
    setDropPosition(position);
  };

  const handleSegmentDragLeave = () => {
    setDragOverIndex(null);
  };

  const handleSegmentDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }

    // Calculate the actual insertion index based on drop position
    let targetIndex = dropIndex;
    if (dropPosition === 'after') {
      targetIndex = dropIndex + 1;
    }

    // Adjust if dragging from above
    if (draggedIndex < targetIndex) {
      targetIndex--;
    }

    // Don't do anything if dropping in the same position
    if (draggedIndex === targetIndex) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }

    const draggedSegment = segments[draggedIndex];
    const targetSegment = segments[targetIndex] || segments[segments.length - 1];

    // Find indices in the main segments array (excluding b-rolls)
    const mainSegments = allSegments.filter(s => !s.parentSegmentId);
    const actualFromIndex = mainSegments.findIndex(s => s.id === draggedSegment.id);
    let actualToIndex = mainSegments.findIndex(s => s.id === targetSegment.id);

    // If dropping after the last segment
    if (targetIndex >= segments.length) {
      actualToIndex = mainSegments.length - 1;
    }

    if (actualFromIndex !== -1 && actualToIndex !== -1) {
      // Call store action to reorder segments with main segment indices
      reorderSegments(actualFromIndex, actualToIndex);
    }

    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleSegmentDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  // Word drag handlers for multi-word selection
  const handleWordDragStart = (e: React.DragEvent, segmentId: string, wordIndex: number) => {
    // If this word is part of selection, drag all selected words
    const isInSelection = selectedWords.some(w => w.segmentId === segmentId && w.wordIndex === wordIndex);

    if (isInSelection && selectedWords.length > 0) {
      setDraggedWords(selectedWords);
    } else {
      // Dragging single word
      setDraggedWords([{ segmentId, wordIndex }]);
      setSelectedWords([]);
    }
  };

  const handleWordDragOver = (e: React.DragEvent, segmentId: string, wordIndex: number) => {
    e.preventDefault();
    e.stopPropagation();

    // Determine if we're in the left or right half of the word
    const target = e.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    const midpoint = rect.left + rect.width / 2;
    const position = e.clientX < midpoint ? 'before' : 'after';

    setDragOverWord({ segmentId, wordIndex, position });
  };

  const handleWordDragLeave = () => {
    setDragOverWord(null);
  };

  const handleWordDrop = (e: React.DragEvent, targetSegmentId: string, targetWordIndex: number) => {
    e.preventDefault();
    e.stopPropagation();

    if (draggedWords.length === 0) {
      setDraggedWords([]);
      setDragOverWord(null);
      return;
    }

    // Adjust target index based on drop position
    let adjustedTargetIndex = targetWordIndex;
    if (dragOverWord?.position === 'after') {
      adjustedTargetIndex = targetWordIndex + 1;
    }

    // Call store action to move words
    moveMultipleWords(draggedWords, targetSegmentId, adjustedTargetIndex);

    // Clear state
    setDraggedWords([]);
    setSelectedWords([]);
    setDragOverWord(null);
  };

  const handleWordDragEnd = () => {
    setDraggedWords([]);
    setDragOverWord(null);
  };

  // Segment mode view - shows clips as separate blocks
  const renderSegmentMode = () => {
    return (
      <div className="space-y-1.5" tabIndex={0}>
        {segments.map((segment, index) => {
          const isActiveSegment = activeSegmentId === segment.id;
          const isHoveredSegment = hoveredSegmentId === segment.id;
          const isDragging = draggedIndex === index;
          const isDropTarget = dragOverIndex === index && draggedIndex !== index;

          return (
            <div key={segment.id} className="relative">
              {/* Drop indicator line - show before */}
              {isDropTarget && dropPosition === 'before' && (
                <div className="absolute -top-1 left-0 right-0 h-1 bg-[#3a8ba5] rounded-full z-10 shadow-lg shadow-[#3a8ba5]/50">
                  <div className="absolute left-0 -top-1 w-2 h-2 bg-[#3a8ba5] rounded-full"></div>
                  <div className="absolute right-0 -top-1 w-2 h-2 bg-[#3a8ba5] rounded-full"></div>
                </div>
              )}

              {/* Drop indicator line - show after */}
              {isDropTarget && dropPosition === 'after' && (
                <div className="absolute -bottom-1 left-0 right-0 h-1 bg-[#3a8ba5] rounded-full z-10 shadow-lg shadow-[#3a8ba5]/50">
                  <div className="absolute left-0 -top-1 w-2 h-2 bg-[#3a8ba5] rounded-full"></div>
                  <div className="absolute right-0 -top-1 w-2 h-2 bg-[#3a8ba5] rounded-full"></div>
                </div>
              )}

              <div
                ref={isActiveSegment ? activeSegmentRef : null}
                draggable
                onDragStart={() => handleSegmentDragStart(index)}
                onDragEnd={handleSegmentDragEnd}
                onDragOver={(e) => handleSegmentDragOver(e, index)}
                onDragLeave={handleSegmentDragLeave}
                onDrop={(e) => handleSegmentDrop(e, index)}
                onClick={() => handleSegmentClick(segment.id)}
                onMouseEnter={() => setHoveredSegmentId(segment.id)}
                onMouseLeave={() => setHoveredSegmentId(null)}
                className={`
                  p-3 rounded border transition-all duration-150 cursor-grab active:cursor-grabbing flex gap-3
                  ${isActiveSegment
                    ? 'border-[#3a8ba5] bg-[#3a8ba5]/10'
                    : isHoveredSegment
                      ? 'border-gray-700 bg-[#1a1a1a]'
                      : 'border-gray-800 bg-transparent hover:bg-[#1a1a1a]/30'
                  }
                  ${isDragging ? 'opacity-50' : 'opacity-100'}
                `}
              >
                {/* Thumbnail */}
                <SegmentThumbnail
                  videoSrc={segment.sourceVideo}
                  startTime={segment.sourceStart}
                  segmentId={segment.id}
                  allSegments={allSegments}
                />

                {/* Content */}
                <div className="flex-1 min-w-0">
                  {/* Segment header */}
                  <div className="flex items-center justify-between mb-2 text-xs">
                    <span className={`font-medium ${isActiveSegment ? 'text-[#3a8ba5]' : 'text-gray-400'}`}>
                      {segment.sourceVideo ? getFilenameWithoutExtension(segment.sourceVideo) : segment.clipId || segment.id}
                    </span>
                    {segment.startTime !== undefined && segment.endTime !== undefined && (
                      <span className="text-gray-500 text-[10px]">
                        {segment.startTime.toFixed(1)}s - {segment.endTime.toFixed(1)}s
                      </span>
                    )}
                  </div>

                  {/* Segment words */}
                  <div className="text-sm leading-relaxed">
                  {segment.words && segment.words.map((word, wordIndex) => {
                    const isHoveredWord = hoveredWord?.segmentId === segment.id && hoveredWord?.wordIndex === wordIndex;
                    const isPlayingWord = activeTimelineWord?.segmentId === segment.id && activeTimelineWord?.wordIndex === wordIndex;
                    const isSelected = selectedWords.some(w => w.segmentId === segment.id && w.wordIndex === wordIndex);
                    const isDraggedWord = draggedWords.some(w => w.segmentId === segment.id && w.wordIndex === wordIndex);
                    const isDropTargetWord = dragOverWord?.segmentId === segment.id && dragOverWord?.wordIndex === wordIndex;

                    return (
                      <span key={`${segment.id}-${wordIndex}`} className="relative inline-block">
                        {/* Drop indicator before word */}
                        {isDropTargetWord && dragOverWord?.position === 'before' && draggedWords.length > 0 && (
                          <span className="absolute -left-0.5 top-0 bottom-0 w-0.5 bg-[#3a8ba5] rounded-full shadow-lg shadow-[#3a8ba5]/50"></span>
                        )}

                        <span
                          ref={isPlayingWord && viewMode === 'segment' ? activeWordRef : null}
                          draggable
                          onDragStart={(e) => handleWordDragStart(e, segment.id, wordIndex)}
                          onDragOver={(e) => handleWordDragOver(e, segment.id, wordIndex)}
                          onDragLeave={handleWordDragLeave}
                          onDrop={(e) => handleWordDrop(e, segment.id, wordIndex)}
                          onDragEnd={handleWordDragEnd}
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
                            transition-all duration-100 cursor-move rounded px-0.5 relative
                            ${isPlayingWord
                              ? 'text-white bg-[#3a8ba5]/30 underline decoration-[#3a8ba5] decoration-2 underline-offset-2'
                              : isActiveSegment
                                ? 'text-gray-300'
                                : 'text-gray-500'
                            }
                            ${isSelected ? 'bg-blue-600/40 text-white' : ''}
                            ${isDraggedWord ? 'opacity-50' : ''}
                            ${isHoveredWord && !isPlayingWord && !isSelected ? 'underline decoration-gray-400 decoration-2 underline-offset-2 bg-[#1a1a1a]' : ''}
                          `}
                        >
                          {word.text}
                        </span>

                        {/* Drop indicator after word */}
                        {isDropTargetWord && dragOverWord?.position === 'after' && draggedWords.length > 0 && (
                          <span className="absolute -right-0.5 top-0 bottom-0 w-0.5 bg-[#3a8ba5] rounded-full shadow-lg shadow-[#3a8ba5]/50"></span>
                        )}
                        {" "}
                      </span>
                    );
                  })}
                </div>
              </div>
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
      <div className="text-sm leading-relaxed" tabIndex={0}>
        {segments.map((segment) => {
          return (
            <span key={segment.id}>
              {segment.words && segment.words.map((word, wordIndex) => {
                const isHoveredWord = hoveredWord?.segmentId === segment.id && hoveredWord?.wordIndex === wordIndex;
                const isHoveredSegment = hoveredSegmentId === segment.id;
                const isPlayingWord = activeTimelineWord?.segmentId === segment.id && activeTimelineWord?.wordIndex === wordIndex;

                return (
                  <span key={`${segment.id}-${wordIndex}`}>
                    <span
                      ref={isPlayingWord && viewMode === 'continuous' ? activeWordRef : null}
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
                        transition-all duration-100 cursor-pointer px-0.5 rounded
                        ${isPlayingWord
                          ? 'text-white bg-[#3a8ba5]/30 underline decoration-[#3a8ba5] decoration-2 underline-offset-2'
                          : isHoveredSegment
                            ? 'text-gray-300'
                            : 'text-gray-500'
                        }
                        ${isHoveredWord && !isPlayingWord ? 'underline decoration-gray-400 decoration-2 underline-offset-2' : ''}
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
    <aside className="w-full bg-[#0f0f0f] overflow-hidden h-screen flex flex-col">
      {/* Header - sticky */}
      <div className="sticky top-0 z-10 p-3 border-b border-gray-700 bg-[#1a1a1a] flex items-center justify-between flex-shrink-0">
        <h2 className="text-sm font-medium text-gray-300">Transcript</h2>

        {/* View mode toggle */}
        <div className="flex items-center gap-1 bg-[#0f0f0f] rounded p-0.5">
          <button
            onClick={() => setViewMode('segment')}
            className={`
              px-2 py-0.5 text-xs rounded transition-all
              ${viewMode === 'segment'
                ? 'bg-[#3a8ba5] text-white'
                : 'text-gray-500 hover:text-gray-400'
              }
            `}
          >
            Segments
          </button>
          <button
            onClick={() => setViewMode('continuous')}
            className={`
              px-2 py-0.5 text-xs rounded transition-all
              ${viewMode === 'continuous'
                ? 'bg-[#3a8ba5] text-white'
                : 'text-gray-500 hover:text-gray-400'
              }
            `}
          >
            Flow
          </button>
        </div>
      </div>

      {/* Content with custom scrollbar */}
      <div
        ref={contentRef}
        className="flex-1 overflow-y-auto px-3 py-2 pb-96 custom-scrollbar"
        style={{
          scrollbarWidth: 'thin',
          scrollbarColor: '#3a3a3a #0f0f0f'
        }}
      >
        {viewMode === 'segment' ? renderSegmentMode() : renderContinuousFlow()}
      </div>
    </aside>
  );
}
