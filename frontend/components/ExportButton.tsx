'use client';

import { useState } from 'react';
import { exportVideo } from '@/lib/player-api';
import { useEditor } from '@/contexts/EditorContext';

/**
 * Example Export Button Component
 *
 * Demonstrates how to export a video using the player API
 * with progress tracking and download functionality.
 */
export default function ExportButton() {
  const { editData } = useEditor();
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const handleExport = async () => {
    try {
      setIsExporting(true);
      setProgress(0);
      setError(null);

      // Export the video at 30fps with the full duration
      const videoBlob = await exportVideo(
        30, // fps
        editData.duration, // duration from edit data
        editData, // edit data for audio processing
        (progress) => {
          setProgress(progress);
        }
      );

      // Download the video
      const url = URL.createObjectURL(videoBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `video-${Date.now()}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setIsExporting(false);
      setProgress(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
      setIsExporting(false);
      setProgress(0);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <button
        onClick={handleExport}
        disabled={isExporting}
        className={`
          px-4 py-2 rounded-lg font-medium transition-all
          ${
            isExporting
              ? 'bg-gray-600 text-gray-300 cursor-not-allowed'
              : 'bg-blue-600 hover:bg-blue-700 text-white'
          }
        `}
      >
        {isExporting ? 'Exporting...' : 'Export Video'}
      </button>

      {isExporting && (
        <div className="w-full bg-gray-700 rounded-full h-2 overflow-hidden">
          <div
            className="bg-blue-500 h-full transition-all duration-300 ease-out"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      )}

      {isExporting && (
        <p className="text-sm text-gray-400 text-center">
          {Math.round(progress * 100)}% complete
        </p>
      )}

      {error && (
        <div className="bg-red-500/20 border border-red-500 rounded-lg p-3 text-sm text-red-200">
          {error}
        </div>
      )}
    </div>
  );
}
