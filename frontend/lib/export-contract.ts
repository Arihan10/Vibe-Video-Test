// RenderSurface interface for video rendering and seeking
// This interface is implemented by components that need to render
// video frames at specific times (e.g., VideoPreview)

export interface RenderSurface {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;

  /** Seek timeline to time (seconds) */
  seek(t: number): Promise<void>;

  /** Render exactly one frame */
  renderFrame(): Promise<void>;
}
