'use client';

import React, { useEffect, useRef } from 'react';
import { usePlayer } from '@/contexts/PlayerContext';
import { useEditor } from '@/contexts/EditorContext';
import EffectsDropdown from './EffectsDropdown';

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 100);
  return `${mins}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
}

interface TimelineHeaderProps {
  onZoomIn: () => void;
  onZoomOut: () => void;
  zoom: number;
  onUploadClick?: () => void;
  onExportClick?: () => void;
}

export default function TimelineHeader({ onZoomIn, onZoomOut, zoom, onUploadClick, onExportClick }: TimelineHeaderProps) {
  const { isPlaying, currentTime, duration, play, pause, seek } = usePlayer();
  const { addLayer, autoGenerateCaptions, selectLayer, editData } = useEditor();

  const waitingForEffectsLayerRef = useRef(false);

  const handlePrevious = () => seek(Math.max(0, currentTime - 5));
  const handleNext = () => seek(Math.min(duration, currentTime + 5));

  // Watch for captions-only layer creation and auto-generate captions when it appears
  useEffect(() => {
    if (waitingForEffectsLayerRef.current) {
      // Find the most recently created captions-only layer (empty one)
      const captionsLayers = editData.layers.filter(l => l.type === 'effects' && l.captionsOnly);
      // Find the one with no effects (the newly created one)
      const emptyCaptionsLayer = captionsLayers.find(l => !l.effects || l.effects.length === 0);

      if (emptyCaptionsLayer) {
        console.log('✅ Captions-only layer created, generating captions...', emptyCaptionsLayer.id);
        waitingForEffectsLayerRef.current = false;
        autoGenerateCaptions(emptyCaptionsLayer.id);
        // Select the new captions layer
        selectLayer(emptyCaptionsLayer.id);
      }
    }
  }, [editData.layers, autoGenerateCaptions, selectLayer]);

  const handleAutoGenerateCaptions = () => {
    // Always create a new captions-only effects layer
    console.log('📝 Creating new captions-only layer...');
    waitingForEffectsLayerRef.current = true;
    addLayer('effects', { captionsOnly: true });
  };

  return (
    <div className="h-12 bg-[#1a1a1a] border-b border-gray-700 flex items-center px-4 gap-4">
      <div className="flex items-center gap-2">
        <button
          onClick={handlePrevious}
          className="w-8 h-8 rounded hover:bg-gray-700 flex items-center justify-center transition-colors"
          title="Previous (5s back)"
        >
          <svg className="w-5 h-5 text-gray-300" fill="currentColor" viewBox="0 0 24 24">
            <path d="M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z" />
          </svg>
        </button>
        <button
          onClick={isPlaying ? pause : play}
          className="w-10 h-10 rounded-full bg-blue-500 hover:bg-blue-600 flex items-center justify-center transition-colors"
          title={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? (
            <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
              <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
            </svg>
          ) : (
            <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>
        <button
          onClick={handleNext}
          className="w-8 h-8 rounded hover:bg-gray-700 flex items-center justify-center transition-colors"
          title="Next (5s forward)"
        >
          <svg className="w-5 h-5 text-gray-300" fill="currentColor" viewBox="0 0 24 24">
            <path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z" />
          </svg>
        </button>
      </div>
      <div className="flex items-center gap-2 text-sm text-gray-300">
        <span className="font-mono">{formatTime(currentTime)}</span>
        <span className="text-gray-500">/</span>
        <span className="font-mono text-gray-500">{formatTime(duration)}</span>
      </div>

      {/* Add Effects Layer and Add Effect buttons */}
      <div className="flex items-center gap-2 ml-4">
        <button
          onClick={() => addLayer('effects')}
          className="px-3 py-1.5 text-xs rounded bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-600/40 transition-colors flex items-center gap-1.5"
          title="Add effects layer"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          <span>Effect Layer</span>
        </button>

        <EffectsDropdown />

        <button
          onClick={handleAutoGenerateCaptions}
          className="px-3 py-1.5 text-xs rounded bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-600/40 transition-colors flex items-center gap-1.5"
          title="Auto-generate captions from transcript"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
          </svg>
          <span>Auto Captions</span>
        </button>

        {onUploadClick && (
          <button
            onClick={onUploadClick}
            className="px-3 py-1.5 text-xs rounded bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-600/40 transition-colors flex items-center gap-1.5"
            title="Upload Video"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            <span>Upload</span>
          </button>
        )}

        {onExportClick && (
          <button
            onClick={onExportClick}
            className="px-3 py-1.5 text-xs rounded bg-green-600/20 hover:bg-green-600/30 text-green-300 border border-green-600/40 transition-colors flex items-center gap-1.5"
            title="Export Video"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            <span>Export</span>
          </button>
        )}
      </div>

      <div className="flex-1" />
      <div className="flex items-center gap-2">
        <button
          onClick={onZoomOut}
          disabled={zoom <= 2.5}
          className="w-8 h-8 rounded hover:bg-gray-700 flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          title="Zoom out"
        >
          <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
          </svg>
        </button>
        <span className="text-xs text-gray-400 font-mono w-12 text-center">{((zoom / 5.0) * 100).toFixed(0)}%</span>
        <button
          onClick={onZoomIn}
          disabled={zoom >= 25.0}
          className="w-8 h-8 rounded hover:bg-gray-700 flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          title="Zoom in"
        >
          <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
        </button>
      </div>
    </div>
  );
}
