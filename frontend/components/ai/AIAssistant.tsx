'use client';

import React, { useState, useRef, useEffect } from 'react';
import ChatMessage from './ChatMessage';
import type { ChatMessage as ChatMessageType } from '@/lib/types';
import { useEditorStore } from '@/stores/editorStore';
import { reconstructBackendResponse } from '@/lib/timeline-state';
import type { BackendResponse } from '@/lib/data-loader';

const initialMessages: ChatMessageType[] = [
  {
    id: '1',
    role: 'assistant',
    content: "Hi! I'm your AI editing assistant. I can help you remove filler words like 'ums and ahs' or 'Cut the section from 2:00 to 3:00'. What would you like to do?",
    timestamp: new Date(),
  },
];

export default function AIAssistant() {
  const [messages, setMessages] = useState<ChatMessageType[]>(initialMessages);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  // Get store state and actions
  const segments = useEditorStore(state => state.segments);
  const clips = useEditorStore(state => state.clips);
  const loadFromBackendResponse = useEditorStore(state => state.loadFromBackendResponse);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage: ChatMessageType = {
      id: Date.now().toString(),
      role: 'user',
      content: input.trim(),
      timestamp: new Date(),
    };

    // Add user message to chat
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      // Check if we have timeline data to send
      if (segments.length === 0 || clips.length === 0) {
        const errorMessage: ChatMessageType = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: 'No video timeline loaded yet. Please upload and process your videos first before asking me to make edits.',
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, errorMessage]);
        return;
      }

      // Reconstruct current timeline state as BackendResponse format
      const currentTimeline = reconstructBackendResponse(segments, clips);
      
      console.log('🤖 Sending AI request with current timeline:', {
        message: userMessage.content,
        timelineEntries: currentTimeline.sequencing.timeline.length,
        segments: segments.length,
        clips: clips.length,
      });

      // Call our Next.js API route (which proxies to backend)
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: userMessage.content,
          currentTimeline,
        }),
      });

      const data = await response.json();

      // Handle error response
      if (!response.ok) {
        // Ensure error content is a string
        let errorContent = 'Sorry, I encountered an error processing your request.';
        if (data.error) {
          errorContent = typeof data.error === 'string' 
            ? data.error 
            : JSON.stringify(data.error);
        } else if (data.detail) {
          errorContent = typeof data.detail === 'string'
            ? data.detail
            : JSON.stringify(data.detail);
        }
        
        const errorMessage: ChatMessageType = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: errorContent,
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, errorMessage]);
        return;
      }

      // If the response includes a new timeline, update the editor
      if (data.timeline) {
        console.log('📦 Received new timeline from AI, updating editor...');
        try {
          const newTimeline = data.timeline as BackendResponse;
          loadFromBackendResponse(newTimeline);
          console.log('✅ Editor updated with new timeline');
        } catch (err) {
          console.error('❌ Failed to update editor with new timeline:', err);
        }
      }

      // Add assistant response - ensure content is a string
      const responseContent = typeof data.response === 'string' 
        ? data.response 
        : (typeof data.message === 'string' ? data.message : 'Done! I\'ve updated your video.');
      
      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: responseContent,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, assistantMessage]);

    } catch (error) {
      console.error('AI request failed:', error);
      const errorMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'Failed to connect to the AI service. Please check your connection and try again.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-[#0f0f0f] flex flex-col flex-1">
      <div className="px-3 py-3 border-b border-gray-700 bg-[#1a1a1a] flex items-center justify-between">
        <h3 className="text-sm font-medium text-gray-300 flex items-center gap-2">
          <svg className="w-4 h-4 text-[#3a8ba5]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
          AI Assistant
        </h3>
      </div>
      <div
        className="flex-1 overflow-y-auto px-3 py-3 space-y-3 custom-scrollbar"
        style={{
          scrollbarWidth: 'thin',
          scrollbarColor: '#3a3a3a #0f0f0f'
        }}
      >
        {messages.map((message) => (
          <ChatMessage key={message.id} message={message} />
        ))}
        {isLoading && (
          <div className="flex gap-2">
            <div className="w-7 h-7 rounded flex items-center justify-center shrink-0 bg-[#3a8ba5]/20 border border-[#3a8ba5]/40">
              <svg className="w-4 h-4 text-[#3a8ba5]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <div className="flex-1 rounded px-3 py-2 bg-[#1a1a1a] border border-gray-800">
              <div className="flex gap-1">
                <div className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                <div className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                <div className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>
      <div className="border-t border-gray-700 px-3 py-3 bg-[#0f0f0f]">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask AI to edit your video..."
            disabled={isLoading}
            className="flex-1 px-3 py-2 bg-[#1a1a1a] border border-gray-700 rounded text-sm text-gray-300 placeholder-gray-500 focus:outline-none focus:border-[#3a8ba5] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="px-3 py-2 bg-[#3a8ba5]/20 hover:bg-[#3a8ba5]/30 disabled:bg-gray-800/40 disabled:cursor-not-allowed text-[#3a8ba5] disabled:text-gray-600 border border-[#3a8ba5]/40 disabled:border-gray-700 rounded flex items-center justify-center transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          </button>
        </form>
      </div>
    </div>
  );
}
