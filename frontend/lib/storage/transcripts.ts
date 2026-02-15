export interface TranscriptData {
  transcript_id: string;
  language_code: string;
  text: string;
  segments: Array<{
    start: number;
    end: number;
    text: string;
    speaker?: string;
  }>;
  words: Array<{
    text: string;
    start: number;
    end: number;
    speaker: string;
  }>;
}

export interface StoredVideo {
  id: string;
  fileName: string;
  duration?: number;
  videoUrl: string; // blob URL or uploaded URL
  preview: string; // thumbnail data URL
  transcript?: TranscriptData;
  uploadedAt: number;
}

const STORAGE_KEY = "vibe_video_transcripts";

export const transcriptStorage = {
  // Get all stored videos
  getAll(): StoredVideo[] {
    if (typeof window === "undefined") return [];

    try {
      const data = localStorage.getItem(STORAGE_KEY);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      console.error("Error reading from localStorage:", error);
      return [];
    }
  },

  // Get a specific video by ID
  getById(id: string): StoredVideo | null {
    const videos = this.getAll();
    return videos.find((v) => v.id === id) || null;
  },

  // Save a video (without transcript initially)
  save(video: Omit<StoredVideo, "uploadedAt">): void {
    if (typeof window === "undefined") return;

    try {
      const videos = this.getAll();
      const existingIndex = videos.findIndex((v) => v.id === video.id);

      const videoToSave: StoredVideo = {
        ...video,
        uploadedAt: Date.now(),
      };

      if (existingIndex >= 0) {
        videos[existingIndex] = videoToSave;
      } else {
        videos.push(videoToSave);
      }

      localStorage.setItem(STORAGE_KEY, JSON.stringify(videos));
    } catch (error) {
      console.error("Error saving to localStorage:", error);
    }
  },

  // Update a video's transcript
  updateTranscript(id: string, transcript: TranscriptData): void {
    if (typeof window === "undefined") return;

    try {
      const videos = this.getAll();
      const index = videos.findIndex((v) => v.id === id);

      if (index >= 0) {
        videos[index] = {
          ...videos[index],
          transcript,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(videos));
      }
    } catch (error) {
      console.error("Error updating transcript in localStorage:", error);
    }
  },

  // Delete a video
  delete(id: string): void {
    if (typeof window === "undefined") return;

    try {
      const videos = this.getAll();
      const filtered = videos.filter((v) => v.id !== id);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
    } catch (error) {
      console.error("Error deleting from localStorage:", error);
    }
  },

  // Clear all stored videos
  clear(): void {
    if (typeof window === "undefined") return;

    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.error("Error clearing localStorage:", error);
    }
  },

  // Get storage size estimate
  getStorageSize(): number {
    if (typeof window === "undefined") return 0;

    try {
      const data = localStorage.getItem(STORAGE_KEY);
      return data ? new Blob([data]).size : 0;
    } catch (error) {
      console.error("Error calculating storage size:", error);
      return 0;
    }
  },
};
