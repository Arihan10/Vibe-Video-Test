'use client';

import React, { useState } from 'react';
import ChatMessage from './ChatMessage';
import type { ChatMessage as ChatMessageType } from '@/lib/types';

const initialMessages: ChatMessageType[] = [
  {
    id: '1',
    role: 'assistant',
    content: "Hi! I'm your AI editing assistant. I can help you remove filler words like 'ums and ahs' or 'Cut the section from 2:00 to 3:00'. What would you like to do?",
    timestamp: new Date(),
  },
];

export default function AIAssistant() {
  const [messages] = useState<ChatMessageType[]>(initialMessages);

  return (
    <div className="bg-[#1a1a1a] rounded-lg border border-gray-800 flex flex-col flex-1">
      <div className="px-4 py-3 border-b border-gray-800 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <svg className="w-4 h-4 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
          AI Assistant
        </h3>
        <button className="text-gray-400 hover:text-gray-300">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.map((message) => (
          <ChatMessage key={message.id} message={message} />
        ))}
      </div>
    </div>
  );
}
