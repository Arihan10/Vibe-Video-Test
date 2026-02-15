'use client';

import React from 'react';
import type { ChatMessage as ChatMessageType } from '@/lib/types';

interface ChatMessageProps {
  message: ChatMessageType;
}

export default function ChatMessage({ message }: ChatMessageProps) {
  const isAssistant = message.role === 'assistant';

  return (
    <div className={`flex gap-2 ${isAssistant ? '' : 'flex-row-reverse'}`}>
      <div className={`w-7 h-7 rounded flex items-center justify-center shrink-0 ${
        isAssistant
          ? 'bg-[#3a8ba5]/20 border border-[#3a8ba5]/40'
          : 'bg-gray-700/40 border border-gray-700'
      }`}>
        {isAssistant ? (
          <svg className="w-4 h-4 text-[#3a8ba5]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
        ) : (
          <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
        )}
      </div>
      <div className={`flex-1 rounded px-3 py-2 border ${
        isAssistant
          ? 'bg-[#1a1a1a] border-gray-800'
          : 'bg-[#3a8ba5]/10 border-[#3a8ba5]/30'
      }`}>
        <p className="text-sm text-gray-300 leading-relaxed">{message.content}</p>
      </div>
    </div>
  );
}
