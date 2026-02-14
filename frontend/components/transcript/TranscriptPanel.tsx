'use client';

import React, { useEffect, useRef } from 'react';
import { usePlayer } from '@/contexts/PlayerContext';
import TranscriptWord from './TranscriptWord';
import transcriptData from '@/lib/sampleTranscript.json';
import type { Transcript } from '@/lib/types';

export default function TranscriptPanel() {
  const { currentTime, seek } = usePlayer();
  const transcript = transcriptData as Transcript;
  const containerRef = useRef<HTMLDivElement>(null);
  const activeWordRef = useRef<HTMLSpanElement>(null);

  const activeWordIndex = transcript.words.findIndex(
    (word) => currentTime >= word.start && currentTime < word.end
  );

  useEffect(() => {
    if (activeWordRef.current && containerRef.current) {
      const container = containerRef.current;
      const activeElement = activeWordRef.current;
      const containerRect = container.getBoundingClientRect();
      const activeRect = activeElement.getBoundingClientRect();

      if (activeRect.top < containerRect.top || activeRect.bottom > containerRect.bottom) {
        activeElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [activeWordIndex]);

  const handleWordClick = (start: number) => seek(start);

  return (
    <div className="w-80 bg-[#1a1a1a] border-r border-gray-800 flex flex-col h-full">
      <div className="px-4 py-3 border-b border-gray-800">
        <h2 className="text-sm font-semibold text-white">Transcript</h2>
      </div>
      <div ref={containerRef} className="flex-1 overflow-y-auto px-4 py-4 leading-relaxed text-sm">
        {transcript.words.map((word, index) => (
          <span key={word.id} ref={index === activeWordIndex ? activeWordRef : null}>
            <TranscriptWord
              word={word}
              isActive={index === activeWordIndex}
              onClick={() => handleWordClick(word.start)}
            />
            {!word.isSilence && ' '}
          </span>
        ))}
      </div>
    </div>
  );
}
