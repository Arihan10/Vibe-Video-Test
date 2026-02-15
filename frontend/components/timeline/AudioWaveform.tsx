'use client';

import React, { useEffect, useRef, useState } from 'react';

interface AudioWaveformProps {
  src: string; // Path to audio/video file
  sourceStart: number; // Start time in source
  sourceEnd: number; // End time in source
  muted: boolean;
  gain: number;
  fadeIn: number;
  fadeOut: number;
}

/**
 * AudioWaveform Component
 *
 * Renders an audio waveform visualization nested inside A-roll clips.
 * For now, this is a placeholder that shows a simple visual representation.
 * In a full implementation, this would extract and visualize actual audio data.
 */
export default function AudioWaveform({
  src,
  sourceStart,
  sourceEnd,
  muted,
  gain,
  fadeIn,
  fadeOut,
}: AudioWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [waveformData, setWaveformData] = useState<number[]>([]);

  useEffect(() => {
    // For now, generate a simple mock waveform
    // In a full implementation, you would:
    // 1. Load the audio from the video file
    // 2. Extract audio data for the sourceStart-sourceEnd range
    // 3. Generate waveform peaks
    generateMockWaveform();
  }, [src, sourceStart, sourceEnd]);

  useEffect(() => {
    if (!canvasRef.current || waveformData.length === 0) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

    // Clear canvas
    ctx.clearRect(0, 0, rect.width, rect.height);

    // Draw waveform
    const barWidth = rect.width / waveformData.length;
    const centerY = rect.height / 2;
    const maxHeight = rect.height * 0.8;

    ctx.fillStyle = muted ? 'rgba(156, 163, 175, 0.3)' : 'rgba(59, 130, 246, 0.5)';

    waveformData.forEach((amplitude, i) => {
      const x = i * barWidth;
      const scaledAmplitude = amplitude * gain; // Apply gain
      const barHeight = scaledAmplitude * maxHeight / 2;

      // Apply fade in/out
      const clipDuration = sourceEnd - sourceStart;
      const time = (i / waveformData.length) * clipDuration;
      let fadeMultiplier = 1;

      if (fadeIn > 0 && time < fadeIn) {
        fadeMultiplier = time / fadeIn;
      } else if (fadeOut > 0 && time > clipDuration - fadeOut) {
        fadeMultiplier = (clipDuration - time) / fadeOut;
      }

      const finalBarHeight = barHeight * fadeMultiplier;

      // Draw bar (centered vertically)
      ctx.fillRect(x, centerY - finalBarHeight, barWidth - 0.5, finalBarHeight * 2);
    });
  }, [waveformData, muted, gain, fadeIn, fadeOut, sourceStart, sourceEnd]);

  const generateMockWaveform = () => {
    // Generate 100 mock amplitude values
    const data: number[] = [];
    for (let i = 0; i < 100; i++) {
      // Create a wave-like pattern with some randomness
      const base = Math.sin(i * 0.1) * 0.5 + 0.5;
      const noise = Math.random() * 0.3;
      data.push(base + noise);
    }
    setWaveformData(data);
  };

  return (
    <div className="absolute inset-0 pointer-events-none opacity-70">
      <canvas
        ref={canvasRef}
        className="w-full h-full"
        style={{ imageRendering: 'pixelated' }}
      />
    </div>
  );
}
