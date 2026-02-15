/**
 * Global file mapping for uploaded videos
 * Maps filenames to blob URLs (and vice versa)
 */

const fileUrlMap = new Map<string, string>();
const reverseUrlMap = new Map<string, string>(); // blob URL -> filename

export function setFileUrl(filename: string, blobUrl: string) {
  fileUrlMap.set(filename, blobUrl);
  reverseUrlMap.set(blobUrl, filename);
  console.log(`📁 Mapped file: ${filename} → ${blobUrl.substring(0, 50)}...`);
}

export function getFileUrl(filename: string): string | undefined {
  return fileUrlMap.get(filename);
}

/**
 * Reverse lookup: get filename from blob URL
 */
export function getFilenameFromUrl(blobUrl: string): string | undefined {
  return reverseUrlMap.get(blobUrl);
}

export function clearFileUrls() {
  // Revoke all blob URLs to free memory
  fileUrlMap.forEach(url => URL.revokeObjectURL(url));
  fileUrlMap.clear();
  reverseUrlMap.clear();
  console.log('🗑️ Cleared all file URL mappings');
}

export function setFileUrlsFromFiles(files: File[]) {
  // Create blob URLs for each file and map them by actual filename
  console.log(`📁 Mapping ${files.length} uploaded files by filename...`);
  files.forEach((file) => {
    const blobUrl = URL.createObjectURL(file);
    setFileUrl(file.name, blobUrl);
  });
  console.log(`✅ Mapped files:`, Array.from(fileUrlMap.keys()));
}

export function getAllMappedFiles(): string[] {
  return Array.from(fileUrlMap.keys());
}
