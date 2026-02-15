/**
 * RenderSurface Interface Contract
 * 
 * Defines the interface that any render surface must implement
 * to work with the video export pipeline.
 * 
 * This contract allows the export system to work with any rendering
 * implementation (WebGL, Canvas 2D, etc.) without coupling to specific
 * rendering logic.
 */
export interface RenderSurface {
  /**
   * The canvas element that contains the rendered frame
   */
  canvas: HTMLCanvasElement;

  /**
   * Width of the canvas in pixels
   */
  width: number;

  /**
   * Height of the canvas in pixels
   */
  height: number;

  /**
   * Seek to a specific time in the timeline
   * @param t Time in seconds
   */
  seek(t: number): Promise<void>;

  /**
   * Render the current frame to the canvas
   * Must be called after seek() to ensure the frame is rendered
   */
  renderFrame(): Promise<void>;

  /**
   * Signal the render surface that an export is in progress.
   * When true, the interactive animation loop should be paused
   * to avoid racing with the export's seek/render calls.
   */
  setExporting?(exporting: boolean): void;
}


