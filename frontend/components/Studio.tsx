'use client';

import { useState, useEffect } from 'react';
import { PlayerProvider } from '@/contexts/PlayerContext';
import { EditorProvider, useEditor } from '@/contexts/EditorContext';
import { usePlayer } from '@/contexts/PlayerContext';
import SegmentDisplay from './SegmentDisplay';
import VideoPreview from './VideoPreview';
import AIAssistant from './ai/AIAssistant';
import AIInput from './ai/AIInput';
import Timeline from './timeline/Timeline';
import VideoUpload from './VideoUpload';
import type { Transcript, TranscriptWord } from '@/lib/types';

function StudioContent() {
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(true);
  const { editData, setEditData, setTranscript } = useEditor();
  const { setDuration } = usePlayer();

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
