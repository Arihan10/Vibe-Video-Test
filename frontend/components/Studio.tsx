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
import type { Transcript, TranscriptWord } from '@/lib/types';

function StudioContent() {
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(384); // 96 * 4 = 384px (w-96)
  const [rightWidth, setRightWidth] = useState(384); // 96 * 4 = 384px (w-96)
  const [isResizingLeft, setIsResizingLeft] = useState(false);
  const [isResizingRight, setIsResizingRight] = useState(false);
  const { editData, setEditData, setTranscript } = useEditor();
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
    // Convert the AssemblyAI format to our app's format
    const convertTranscript = async (): Promise<Transcript> => {
      try {
        const response = await fetch('/example.json');
        const data = await response.json();

        // Convert words from AssemblyAI format (milliseconds) to our format (seconds)
        interface AssemblyAIWord {
          text: string;
          start: number;
          end: number;
          confidence?: number;
          speaker?: string;
        }

        const words: TranscriptWord[] = data.words.map((word: AssemblyAIWord, index: number) => ({
          id: `w${index + 1}`,
          text: word.text,
          start: word.start / 1000, // Convert milliseconds to seconds
          end: word.end / 1000,     // Convert milliseconds to seconds
        }));

        return { words };
      } catch (error) {
        console.error('Failed to load transcript:', error);
        return { words: [] };
      }
    };

    // Load and set the transcript
    const transcript = await convertTranscript();
    setTranscript(transcript);

    // Create a new edit data with the uploaded video using segment-based architecture
    const segmentId = 'segment_uploaded_1';
    const newEditData = {
      duration: duration,
      segments: [
        {
          id: segmentId,
          src: videoUrl,
          sourceStart: 0,
          sourceEnd: duration,
        },
      ],
      layers: [
        {
          id: 'Video',
          zIndex: 1,
          clips: [
            {
              id: 'Uploaded Video',
              segmentId: segmentId,
              timelineStart: 0,
              timelineEnd: duration,
              transform: { x: 0, y: 0, scale: 1, rotation: 0 },
              opacity: 1.0,
            },
          ],
        },
      ],
    };

    setEditData(newEditData);
    setDuration(duration);
    setIsUploadModalOpen(false);
  };

  // Sync duration from editData to player
  useEffect(() => {
    setDuration(editData.duration);
  }, [editData.duration, setDuration]);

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
        <div className="flex-1 flex items-center justify-center p-8 min-w-0">
          <VideoPreview />
        </div>

        {/* Right resize handle */}
        <div
          onMouseDown={handleRightResize}
          className={`w-1 cursor-ew-resize hover:bg-blue-500 transition-colors flex-shrink-0 ${isResizingRight ? 'bg-blue-500' : 'bg-gray-900'}`}
        />

        {/* Right: AI Assistant and Suggestions */}
        <div style={{ width: `${rightWidth}px` }} className="flex-shrink-0 flex-col h-full gap-4 p-4 bg-[#0a0a0a] flex overflow-hidden">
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
        onVideoUploaded={handleVideoUploaded}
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
