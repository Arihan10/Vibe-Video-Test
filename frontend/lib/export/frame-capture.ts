/**
 * Frame Capture Module
 * 
 * Captures frames from an HTMLCanvasElement and converts them
 * to a format suitable for FFmpeg encoding.
 */

/**
 * Capture a frame from a canvas as JPEG data
 * 
 * Uses canvas.toBlob() to convert the canvas content to a JPEG image,
 * then converts the Blob to Uint8Array for FFmpeg filesystem.
 * 
 * @param canvas The canvas element to capture from
 * @param quality JPEG quality (0-1), default 0.95
 * @returns Promise that resolves to the frame data as Uint8Array
 * @throws Error if canvas capture fails
 */
export async function captureFrame(
  canvas: HTMLCanvasElement,
  quality: number = 0.95
): Promise<Uint8Array> {
  if (!canvas) {
    throw new Error("Canvas element is required");
  }

  // Validate quality parameter
  if (quality < 0 || quality > 1) {
    throw new Error("Quality must be between 0 and 1");
  }

  return new Promise<Uint8Array>((resolve, reject) => {
    // Convert canvas to JPEG blob
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Failed to capture frame from canvas"));
          return;
        }

        // Convert Blob to Uint8Array for FFmpeg filesystem
        const reader = new FileReader();
        reader.onloadend = () => {
          if (reader.result instanceof ArrayBuffer) {
            resolve(new Uint8Array(reader.result));
          } else {
            reject(new Error("Failed to convert blob to Uint8Array"));
          }
        };
        reader.onerror = () => {
          reject(new Error("Failed to read blob data"));
        };
        reader.readAsArrayBuffer(blob);
      },
      "image/jpeg", // MIME type
      quality // JPEG quality (0-1)
    );
  });
}


