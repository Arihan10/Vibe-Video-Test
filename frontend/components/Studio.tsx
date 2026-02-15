'use client';

import { useState, useEffect } from 'react';
import { PlayerProvider } from '@/contexts/PlayerContext';
import { EditorProvider, useEditor } from '@/contexts/EditorContext';
import { usePlayer } from '@/contexts/PlayerContext';
import SegmentDisplay from './SegmentDisplay';
import VideoPreview from './VideoPreview';
import AIAssistant from './ai/AIAssistant';
import Timeline from './timeline/Timeline';
import VideoUpload from './VideoUpload';
import SimpleUpload from './SimpleUpload';
import ExportDialog from './ExportDialog';
import type { TranscriptData } from '@/lib/storage/transcripts';

function StudioContent() {
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false); // Changed to false - using reese_recordings data
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [leftWidth, setLeftWidth] = useState(384); // 96 * 4 = 384px (w-96)
  const [rightWidth, setRightWidth] = useState(384); // 96 * 4 = 384px (w-96)
  const [isResizingLeft, setIsResizingLeft] = useState(false);
  const [isResizingRight, setIsResizingRight] = useState(false);
  const { editData } = useEditor();
  const { setDuration, setCurrentTime } = usePlayer();

  // Sync duration from editor to player and move playhead to end of last clip
  useEffect(() => {
    if (editData.duration > 0) {
      setDuration(editData.duration);
      // Set currentTime to the end of the timeline
      setCurrentTime(editData.duration);
    }
  }, [editData.duration, setDuration, setCurrentTime]);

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
      <Timeline
        onUploadClick={() => setIsUploadModalOpen(true)}
        onExportClick={() => setIsExportDialogOpen(true)}
      />

      {/* Upload Modal */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="relative bg-white rounded-lg shadow-xl max-w-4xl w-full mx-4 p-6">
            <button
              onClick={() => setIsUploadModalOpen(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <h2 className="text-2xl font-bold mb-4">Upload Videos</h2>
            <SimpleUpload />
          </div>
        </div>
      )}

      {/* Export Dialog */}
      <ExportDialog
        isOpen={isExportDialogOpen}
        onClose={() => setIsExportDialogOpen(false)}
      />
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
