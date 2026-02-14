"use client";

import { useState } from "react";

// Mock segments - replace with real data from backend
const initialSegments = [
  { id: 1, text: "Welcome to this video tutorial" },
  { id: 2, text: "Today we're going to learn about" },
  { id: 3, text: "the basics of video editing" },
  { id: 4, text: "It's really simple once you get started" },
  { id: 5, text: "Let me show you how it works" },
  { id: 6, text: "This is another segment" },
  { id: 7, text: "And here's one more" },
  { id: 8, text: "Keep going with more content" },
  { id: 9, text: "This should be scrollable" },
  { id: 10, text: "When there's too much content" },
];

export default function SegmentDisplay() {
  const [segments, setSegments] = useState(initialSegments);
  const [activeSegmentId, setActiveSegmentId] = useState(1);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const handleKeyDown = (e: React.KeyboardEvent, id: number) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const segment = segments.find(seg => seg.id === id);
      if (!segment) return;

      const words = segment.text.split(" ");
      if (words.length > 0) {
        words.pop(); // Remove last word
        const newText = words.join(" ");
        setSegments(segments.map(seg =>
          seg.id === id ? { ...seg, text: newText } : seg
        ));
      }
    }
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

  return (
    <aside className="w-96 bg-black overflow-y-auto h-screen">
      <div className="p-12">
        <div className="space-y-2">
          {segments.map((segment, index) => (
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
              <div
                onClick={() => setActiveSegmentId(segment.id)}
                onKeyDown={(e) => handleKeyDown(e, segment.id)}
                tabIndex={0}
                className="flex-1 cursor-pointer outline-none"
              >
                <p
                  className={`
                    text-xl font-semibold leading-tight transition-colors duration-200
                    ${activeSegmentId === segment.id ? 'text-white' : 'text-gray-600 hover:text-white'}
                  `}
                >
                  {segment.text.split(" ").map((word, wordIndex) => (
                    <span key={wordIndex}>
                      <span className="hover:underline hover:decoration-2 hover:underline-offset-4 transition-all duration-200">
                        {word}
                      </span>
                      {wordIndex < segment.text.split(" ").length - 1 ? " " : ""}
                    </span>
                  ))}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
