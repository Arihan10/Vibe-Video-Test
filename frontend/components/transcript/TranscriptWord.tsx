'use client';

import React from 'react';
import type { TranscriptWord as TranscriptWordType } from '@/lib/types';

interface TranscriptWordProps {
  word: TranscriptWordType;
  isActive: boolean;
  onClick: () => void;
}

export default function TranscriptWord({ word, isActive, onClick }: TranscriptWordProps) {
  if (word.isSilence) {
    return (
      <span className="italic text-gray-600 text-sm mx-1">
        {word.text}
      </span>
    );
  }

  return (
    <span
      onClick={onClick}
      className={`cursor-pointer transition-colors ${
        isActive
          ? 'text-white bg-blue-500/20 px-0.5 rounded'
          : 'text-gray-400 hover:text-gray-300'
      }`}
    >
      {word.text}
    </span>
  );
}
