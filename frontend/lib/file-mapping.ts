/**
 * Global file mapping for uploaded videos
 * Maps clip IDs (e.g., "clip_0") to blob URLs
 */

const fileUrlMap = new Map<string, string>();

export function setFileUrl(clipId: string, blobUrl: string) {
  fileUrlMap.set(clipId, blobUrl);
}

export function getFileUrl(clipId: string): string | undefined {
  return fileUrlMap.get(clipId);
}

export function clearFileUrls() {
  // Revoke all blob URLs to free memory
  fileUrlMap.forEach(url => URL.revokeObjectURL(url));
  fileUrlMap.clear();
}

export function setFileUrlsFromFiles(files: File[]) {
  // Create blob URLs for each file and map them by index
  files.forEach((file, index) => {
    const blobUrl = URL.createObjectURL(file);
    setFileUrl(`clip_${index}`, blobUrl);
  });
}
