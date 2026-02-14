# Video Export Module

Browser-based video export using FFmpeg WASM and WebGL rendering.

## Architecture

```
┌─────────────────────┐
│   VideoPreview      │  WebGL Renderer
│   (RenderSurface)   │
└──────────┬──────────┘
           │ implements
           ▼
┌─────────────────────┐
│  RenderSurface      │  Interface
│  - seek()           │
│  - renderFrame()    │
│  - canvas           │
└──────────┬──────────┘
           │ used by
           ▼
┌─────────────────────┐
│  exportVideo()      │  Export Function
│  - Capture frames   │
│  - Encode with      │
│    FFmpeg WASM      │
└──────────┬──────────┘
           │ uses
           ▼
┌─────────────────────┐
│  FFmpeg WASM        │  Video Encoder
│  - Frame encoding   │
│  - MP4 output       │
└─────────────────────┘
```

## Module Components

### 1. RenderSurface Interface (`render-surface.ts`)

Defines the contract that any renderer must implement:

```typescript
export interface RenderSurface {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  seek(t: number): Promise<void>;
  renderFrame(): Promise<void>;
}
```

This abstraction allows the export system to work with any renderer (WebGL, Canvas 2D, etc.).

### 2. FFmpeg Helper (`ffmpeg-helper.ts`)

Singleton FFmpeg instance management:

```typescript
import { initFFmpeg } from '@/lib/export';

// Initialize FFmpeg (cached after first call)
const ffmpeg = await initFFmpeg();
```

Features:
- Lazy loading from CDN
- Singleton pattern (one instance per session)
- Automatic retry on failure

### 3. Frame Capture (`frame-capture.ts`)

Converts canvas frames to JPEG for FFmpeg:

```typescript
import { captureFrame } from '@/lib/export';

// Capture at 95% quality (default)
const frameData = await captureFrame(canvas);

// Capture at 80% quality
const frameData = await captureFrame(canvas, 0.8);
```

### 4. Video Export (`export-video.ts`)

Main export orchestration:

```typescript
import { exportVideo } from '@/lib/export';
import { getPlayerAPI } from '@/lib/player-api';

const renderSurface = getPlayerAPI();

const videoBlob = await exportVideo(
  renderSurface,
  30,    // fps
  10,    // duration in seconds
  (progress) => console.log(`${progress * 100}%`),
  abortController.signal
);
```

## Export Pipeline

```
1. Initialize FFmpeg WASM
   ↓
2. For each frame:
   - Seek to frame time
   - Render frame to canvas
   - Capture as JPEG
   - Write to FFmpeg filesystem
   ↓
3. Encode frames to MP4
   - H.264 codec
   - yuv420p pixel format
   - CRF 18 quality
   ↓
4. Read output file
   ↓
5. Cleanup temp files
   ↓
6. Return video Blob
```

## Usage Examples

### Basic Export

```typescript
import { exportVideo } from '@/lib/player-api';

const blob = await exportVideo(30, 10);

// Download
const url = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url;
a.download = 'video.mp4';
a.click();
```

### With Progress Tracking

```typescript
import { exportVideo } from '@/lib/player-api';

const blob = await exportVideo(
  30,
  10,
  (progress) => {
    updateProgressBar(progress * 100);
  }
);
```

### With Cancellation

```typescript
import { exportVideo } from '@/lib/player-api';

const controller = new AbortController();

// Start export
const promise = exportVideo(30, 10, undefined, controller.signal);

// Cancel button
button.onclick = () => controller.abort();

try {
  const blob = await promise;
} catch (error) {
  if (error.message.includes('aborted')) {
    console.log('User cancelled export');
  }
}
```

### React Component

```typescript
'use client';

import { useState } from 'react';
import { exportVideo } from '@/lib/player-api';

export default function ExportButton() {
  const [progress, setProgress] = useState(0);

  const handleExport = async () => {
    const blob = await exportVideo(30, 10, setProgress);
    // Download blob...
  };

  return (
    <div>
      <button onClick={handleExport}>Export</button>
      <progress value={progress} max={1} />
    </div>
  );
}
```

## Performance Considerations

### Frame Capture

- **JPEG Quality**: Default 95% provides good quality/size balance
- Lower quality = faster encoding, smaller file
- Higher quality = slower encoding, larger file

### FFmpeg Settings

Current settings (in `export-video.ts`):
- **Codec**: libx264 (H.264)
- **Pixel Format**: yuv420p (maximum compatibility)
- **CRF**: 18 (high quality, 0-51 scale where 0 is lossless)

Adjust CRF for different quality/size tradeoffs:
- **CRF 18-23**: High quality (default)
- **CRF 23-28**: Medium quality
- **CRF 28+**: Low quality (smaller file)

### Memory Usage

- Each frame is temporarily stored in FFmpeg's virtual filesystem
- Frames are automatically cleaned up after encoding
- For long videos (>60s), consider exporting in segments

## Troubleshooting

### "Player API not available"

The VideoPreview component hasn't mounted yet. Ensure:
```typescript
const api = getPlayerAPI();
if (!api) {
  console.error('Wait for video player to initialize');
  return;
}
```

### FFmpeg Load Failure

Check network connection - FFmpeg loads from unpkg.com CDN:
```
https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm/
```

If behind a firewall, consider hosting FFmpeg files locally.

### Export Crashes or Hangs

- Check browser console for errors
- Ensure canvas is rendering correctly
- Try reducing FPS or duration
- Check available memory

### Output Video Issues

**Black frames**: RenderSurface.renderFrame() not waiting properly
**Wrong timing**: RenderSurface.seek() not accurate
**Corrupted video**: FFmpeg encoding failed, check console

## Browser Support

- **Chrome/Edge**: Full support (recommended)
- **Firefox**: Full support
- **Safari**: Limited support (SharedArrayBuffer issues)

Safari requires specific HTTP headers:
```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

## File Size Reference

Approximate file sizes for 540x960 (9:16) video:

| Duration | FPS | CRF 18 | CRF 23 | CRF 28 |
|----------|-----|--------|--------|--------|
| 10s      | 30  | ~15 MB | ~10 MB | ~6 MB  |
| 30s      | 30  | ~45 MB | ~30 MB | ~18 MB |
| 60s      | 30  | ~90 MB | ~60 MB | ~36 MB |

## API Reference

See [PLAYER_API.md](../../PLAYER_API.md) for complete API documentation.
