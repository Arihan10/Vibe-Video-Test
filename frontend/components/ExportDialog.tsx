'use client';

import { useState } from 'react';
import { exportVideo } from '@/lib/player-api';
import { usePlayer } from '@/contexts/PlayerContext';
import { useEditor } from '@/contexts/EditorContext';

interface ExportDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function ExportDialog({ isOpen, onClose }: ExportDialogProps) {
  const { duration } = usePlayer();
  const { editData } = useEditor();

  const [fps, setFps] = useState(30);
  const [quality, setQuality] = useState<'high' | 'medium' | 'low'>('high');
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [abortController, setAbortController] = useState<AbortController | null>(null);

  const qualityToCRF = {
    high: 18,
    medium: 23,
    low: 28,
  };

  const estimatedSize = () => {
    const crf = qualityToCRF[quality];
    const baseSizePerSecond = crf === 18 ? 1.5 : crf === 23 ? 1.0 : 0.6; // MB per second
    return (duration * baseSizePerSecond).toFixed(1);
  };

  const handleExport = async () => {
    try {
      setIsExporting(true);
      setError(null);
      setProgress(0);

      const controller = new AbortController();
      setAbortController(controller);

      console.log(`[Export] Starting export: ${duration}s at ${fps}fps, quality=${quality}`);

      // Check if we're in a browser environment
      if (typeof window === 'undefined') {
        throw new Error('Export can only run in the browser');
      }

      const videoBlob = await exportVideo(
        fps,
        duration,
        editData,
        (p) => {
          setProgress(p);
          console.log(`[Export] Progress: ${(p * 100).toFixed(1)}%`);
        },
        controller.signal
      );

      console.log(`[Export] Export complete! Blob size: ${(videoBlob.size / 1024 / 1024).toFixed(2)} MB`);

      // Trigger download
      const url = URL.createObjectURL(videoBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `video-${Date.now()}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      console.log(`[Export] Download triggered`);

      // Close dialog after successful export
      setTimeout(() => {
        onClose();
        setIsExporting(false);
        setProgress(0);
        setAbortController(null);
      }, 500);
    } catch (err) {
      console.error('[Export] Export failed:', err);
      if (err instanceof Error && err.message.includes('aborted')) {
        setError('Export cancelled');
      } else {
        setError(err instanceof Error ? err.message : 'Export failed');
      }
      setIsExporting(false);
      setAbortController(null);
    }
  };

  const handleCancel = () => {
    if (abortController) {
      console.log('[Export] Cancelling export...');
      abortController.abort();
    }
  };

  const handleClose = () => {
    if (!isExporting) {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" data-modal="export">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={handleClose}
      />

      {/* Modal Content */}
      <div className="relative bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl shadow-2xl w-full max-w-md">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#2a2a2a]">
          <h2 className="text-lg font-semibold text-white">Export Video</h2>
          {!isExporting && (
            <button
              onClick={handleClose}
              className="text-gray-400 hover:text-white transition-colors p-1 rounded hover:bg-[#2a2a2a]"
              aria-label="Close"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {!isExporting ? (
            <>
              {/* Duration Display */}
              <div className="bg-[#0a0a0a] border border-[#2a2a2a] rounded-lg p-4">
                <div className="text-sm text-gray-400 mb-1">Duration</div>
                <div className="text-2xl font-semibold text-white">{duration.toFixed(2)}s</div>
              </div>

              {/* FPS Setting */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Frame Rate (FPS)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[24, 30, 60].map((fpsOption) => (
                    <button
                      key={fpsOption}
                      onClick={() => setFps(fpsOption)}
                      className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                        fps === fpsOption
                          ? 'bg-blue-600 text-white'
                          : 'bg-[#2a2a2a] text-gray-300 hover:bg-[#3a3a3a]'
                      }`}
                    >
                      {fpsOption} FPS
                    </button>
                  ))}
                </div>
              </div>

              {/* Quality Setting */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Quality
                </label>
                <div className="space-y-2">
                  {[
                    { value: 'high' as const, label: 'High', desc: 'Best quality, larger file' },
                    { value: 'medium' as const, label: 'Medium', desc: 'Balanced quality & size' },
                    { value: 'low' as const, label: 'Low', desc: 'Smaller file, lower quality' },
                  ].map((option) => (
                    <button
                      key={option.value}
                      onClick={() => setQuality(option.value)}
                      className={`w-full text-left px-4 py-3 rounded-lg transition-colors ${
                        quality === option.value
                          ? 'bg-blue-600 text-white border border-blue-500'
                          : 'bg-[#2a2a2a] text-gray-300 hover:bg-[#3a3a3a] border border-[#3a3a3a]'
                      }`}
                    >
                      <div className="font-medium">{option.label}</div>
                      <div className="text-xs opacity-75">{option.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Estimated Size */}
              <div className="bg-[#0a0a0a] border border-[#2a2a2a] rounded-lg p-4">
                <div className="text-sm text-gray-400 mb-1">Estimated File Size</div>
                <div className="text-xl font-semibold text-white">~{estimatedSize()} MB</div>
              </div>

              {/* Error Display */}
              {error && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
                  <div className="text-sm text-red-400">{error}</div>
                </div>
              )}

              {/* Export Button */}
              <button
                onClick={handleExport}
                className="w-full px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Export Video
              </button>
            </>
          ) : (
            <>
              {/* Progress Display */}
              <div className="space-y-4">
                <div className="text-center">
                  <div className="text-3xl font-bold text-white mb-2">
                    {Math.round(progress * 100)}%
                  </div>
                  <div className="text-sm text-gray-400">
                    {progress < 0.8
                      ? 'Rendering frames...'
                      : progress < 0.9
                      ? 'Encoding video...'
                      : progress < 0.95
                      ? 'Processing audio...'
                      : 'Finalizing...'}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="relative w-full h-2 bg-[#2a2a2a] rounded-full overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 bg-blue-600 transition-all duration-300"
                    style={{ width: `${progress * 100}%` }}
                  />
                </div>

                {/* Cancel Button */}
                <button
                  onClick={handleCancel}
                  className="w-full px-6 py-3 bg-[#2a2a2a] hover:bg-[#3a3a3a] text-white font-medium rounded-lg transition-colors"
                >
                  Cancel Export
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
