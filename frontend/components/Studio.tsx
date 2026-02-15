'use client';

import { useState } from 'react';
import { PlayerProvider } from '@/contexts/PlayerContext';
import { EditorProvider } from '@/contexts/EditorContext';
import { usePlayer } from '@/contexts/PlayerContext';
import SegmentDisplay from './SegmentDisplay';
import VideoPreview from './VideoPreview';
import AIAssistant from './ai/AIAssistant';
import Timeline from './timeline/Timeline';
import VideoUpload from './VideoUpload';
import type { TranscriptData } from '@/lib/storage/transcripts';

function StudioContent() {
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false); // Changed to false - using reese_recordings data
  const [leftWidth, setLeftWidth] = useState(384); // 96 * 4 = 384px (w-96)
  const [rightWidth, setRightWidth] = useState(384); // 96 * 4 = 384px (w-96)
  const [isResizingLeft, setIsResizingLeft] = useState(false);
  const [isResizingRight, setIsResizingRight] = useState(false);
  // const { editData, setEditData, setTranscript } = useEditor(); // TODO: Remove EditorContext later
  const { setDuration } = usePlayer();

  const handleLeftResize = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizingLeft(true);
    const startX = e.clientX;
    const startWidth = leftWidth;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.clientX - startX;
      const newWidth = Math.max(280, Math.min(800, startWidth + deltaX));
      setLeftWidth(newWidth);
    };

    const handleMouseUp = () => {
      setIsResizingLeft(false);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleRightResize = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizingRight(true);
    const startX = e.clientX;
    const startWidth = rightWidth;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = startX - moveEvent.clientX;
      const newWidth = Math.max(280, Math.min(800, startWidth + deltaX));
      setRightWidth(newWidth);
    };

    const handleMouseUp = () => {
      setIsResizingRight(false);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleVideoUploaded = async (_file: File, duration: number, videoUrl: string) => {
    // TODO: Implement video upload with new architecture
    console.log('Video uploaded:', { duration, videoUrl });
    setDuration(duration);
    // Don't close modal - user may want to enhance audio or upload more files
    // setIsUploadModalOpen(false);
  };

  const handleTranscriptReady = (videoId: string, transcriptData: TranscriptData) => {
    // TODO: Implement transcript integration with new architecture
    console.log(`Transcript ready for video ${videoId}:`, transcriptData);
  };

  const handleAudioEnhanced = (videoId: string, enhancedAudioUrl: string) => {
    // Enhanced audio is now available at the public URL
    console.log(`Audio enhanced for video ${videoId}:`, enhancedAudioUrl);
    console.log(`Use this URL to override the video's audio: ${enhancedAudioUrl}`);
    // TODO: Integrate with video player to use enhanced audio
    // This URL can be used in the <audio> element or video player to override the original audio
  };

  return (
    <div className="flex flex-col h-screen bg-[#0a0a0a] overflow-hidden">
      {/* Main content area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left: Segment Display (Transcript panel) */}
        <div style={{ width: `${leftWidth}px` }} className="flex-shrink-0 overflow-hidden">
          <SegmentDisplay />
        </div>

        {/* Left resize handle */}
        <div
          onMouseDown={handleLeftResize}
          className={`w-1 cursor-ew-resize hover:bg-blue-500 transition-colors flex-shrink-0 ${isResizingLeft ? 'bg-blue-500' : 'bg-gray-900'}`}
        />

        {/* Center: Video preview */}
        <div className="flex-1 flex items-center justify-center p-8 min-w-0 relative">
          <VideoPreview />

          {/* Upload Video Button - Floating */}
          <button
            onClick={() => setIsUploadModalOpen(true)}
            className="absolute top-4 right-4 flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-lg transition-all z-10"
            title="Upload Video"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
              />
            </svg>
            Upload
          </button>
        </div>

        {/* Right resize handle */}
        <div
          onMouseDown={handleRightResize}
          className={`w-1 cursor-ew-resize hover:bg-blue-500 transition-colors flex-shrink-0 ${isResizingRight ? 'bg-blue-500' : 'bg-gray-900'}`}
        />

        {/* Right: AI Assistant and Suggestions */}
        <div style={{ width: `${rightWidth}px` }} className="flex-shrink-0 flex-col h-full gap-4 bg-[#0a0a0a] flex overflow-hidden">
          <AIAssistant />
        </div>
      </div>

      {/* Bottom: Timeline */}
      <Timeline />

      {/* Upload Modal */}
      {isUploadModalOpen && (
        <VideoUpload
          key="upload-modal"
          endpoint="/api/v1/videos"
          maxFiles={10}
          maxSizeMB={500}
          isOpen={isUploadModalOpen}
          onClose={() => setIsUploadModalOpen(false)}
          onVideoUploaded={handleVideoUploaded}
          onTranscriptReady={handleTranscriptReady}
          onAudioEnhanced={handleAudioEnhanced}
        />
      )}
    </div>
  );
}

export default function Studio() {
  return (
    <PlayerProvider>
      <EditorProvider>
        <StudioContent />
      </EditorProvider>
    </PlayerProvider>
  );
}
