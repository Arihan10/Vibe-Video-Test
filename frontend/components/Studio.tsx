'use client';

import React, { useState, useEffect } from 'react';
import { PlayerProvider } from '@/contexts/PlayerContext';
import { EditorProvider, useEditor } from '@/contexts/EditorContext';
import { TranscriptProvider } from '@/contexts/TranscriptContext';
import { usePlayer } from '@/contexts/PlayerContext';
import SegmentDisplay from './Transcript';
import VideoPreview from './VideoPreview';
import AIAssistant from './ai/AIAssistant';
import AIInput from './ai/AIInput';
import Timeline from './timeline/Timeline';
import VideoUpload from './VideoUpload';

function StudioContent() {
  const { editData } = useEditor();
  const { setDuration } = usePlayer();
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);

  // Sync duration from editData to player
  useEffect(() => {
    setDuration(editData.duration);
  }, [editData.duration, setDuration]);

  return (
    <>
      <div className="flex flex-col h-screen bg-[#0a0a0a] overflow-hidden">

        {/* Main content area */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left: Segment display */}
          <SegmentDisplay />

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
    </>
  );
}

export default function Studio() {
  return (
    <PlayerProvider>
      <EditorProvider>
        <TranscriptProvider>
          <StudioContent />
        </TranscriptProvider>
      </EditorProvider>
    </PlayerProvider>
  );
}
