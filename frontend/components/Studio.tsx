'use client';

import React, { useState } from 'react';
import { PlayerProvider } from '@/contexts/PlayerContext';
import { EditorProvider } from '@/contexts/EditorContext';
import TranscriptPanel from './transcript/TranscriptPanel';
import VideoPreview from './VideoPreview';
import AIAssistant from './ai/AIAssistant';
import AIInput from './ai/AIInput';
import SuggestionsPanel from './suggestions/SuggestionsPanel';
import ActionToolbar from './toolbar/ActionToolbar';
import Timeline from './timeline/Timeline';
import VideoUpload from './VideoUpload';

export default function Studio() {
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);

  return (
    <PlayerProvider>
      <EditorProvider>
        <div className="flex flex-col h-screen bg-[#0a0a0a] overflow-hidden"> 

          {/* Main content area */}
          <div className="flex-1 flex overflow-hidden">
            {/* Left: Transcript panel */}
            <TranscriptPanel />

            {/* Center: Video preview and AI input */}
            <div className="flex-1 flex flex-col min-w-0">
              {/* Video preview */}
              <div className="flex-1 flex items-center justify-center p-8">
                <div className="w-full max-w-lg">
                  <VideoPreview />
                </div>
              </div>

              {/* AI input at bottom of center column */}
              <AIInput />
            </div>

            {/* Right: AI Assistant and Suggestions */}
            <div className="w-72 flex flex-col h-full gap-4 p-4 bg-[#0a0a0a]">
              <AIAssistant />
            </div>
          </div>

          {/* Bottom: Timeline */}
          <Timeline />

          {/* Upload Modal */}
          <VideoUpload
            endpoint="/api/v1/videos"
            maxFiles={10}
            maxSizeMB={500}
            isOpen={isUploadModalOpen}
            onClose={() => setIsUploadModalOpen(false)}
          />
        </div>
      </EditorProvider>
    </PlayerProvider>
  );
}
