"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { transcriptStorage, type TranscriptData } from "@/lib/storage/transcripts";
import { AdobeVoiceEnhancer, extractAudioFromVideo, VoiceEnhancementError } from "@/lib/voice-enhancement";
import { uploadVideosForEditing, type FileUploadProgress } from "@/lib/api/upload";
import { useEditor } from "@/contexts/EditorContext";
import { useEditorStore } from "@/stores/editorStore";

interface UploadedFile {
  id: string;
  file: File;
  preview: string;
  status: "pending" | "uploading" | "transcribing" | "success" | "error";
  url?: string;
  duration?: number;
  transcript?: TranscriptData;
  transcriptProgress?: string;
  enhancementStatus?: "idle" | "enhancing" | "enhanced" | "error";
  enhancementProgress?: string;
  enhancedAudioUrl?: string;
  uploadProgress?: number;
  uploadMessage?: string;
}

interface VideoUploadProps {
  endpoint?: string;
  maxFiles?: number;
  maxSizeMB?: number;
  isOpen?: boolean;
  onClose?: () => void;
  onVideoUploaded?: (file: File, duration: number, videoUrl: string) => void;
  onTranscriptReady?: (videoId: string, transcript: TranscriptData) => void;
  onAudioEnhanced?: (videoId: string, enhancedAudioUrl: string) => void;
}

export default function VideoUpload({
  endpoint = "/api/v1/videos",
  maxFiles = 10,
  maxSizeMB = 500,
  isOpen = true,
  onClose,
  onVideoUploaded,
  onTranscriptReady,
  onAudioEnhanced,
}: VideoUploadProps) {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [storageSize, setStorageSize] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasLoadedRef = useRef(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadMessage, setUploadMessage] = useState('');
  const { setEditData } = useEditor();

  // Load stored videos from localStorage on mount (only once)
  useEffect(() => {
    if (hasLoadedRef.current || !isOpen) return;
    hasLoadedRef.current = true;

    const storedVideos = transcriptStorage.getAll();
    const loadedFiles: UploadedFile[] = storedVideos.map((video) => ({
      id: video.id,
      file: new File([], video.fileName), // Placeholder file object
      preview: video.preview,
      status: video.transcript ? "success" : "pending",
      url: video.videoUrl,
      duration: video.duration,
      transcript: video.transcript,
    }));
    setFiles(loadedFiles);
    setStorageSize(transcriptStorage.getStorageSize());
  }, [isOpen]);

  // Update storage size whenever files change
  useEffect(() => {
    setStorageSize(transcriptStorage.getStorageSize());
  }, [files]);

  const validateFile = (file: File): string | null => {
    // Check if file is a video
    if (!file.type.startsWith("video/")) {
      return `${file.name} is not a video file`;
    }

    // Check file size
    const maxSizeBytes = maxSizeMB * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      return `${file.name} exceeds ${maxSizeMB}MB limit`;
    }

    return null;
  };

  const createPreview = (file: File): Promise<{ preview: string; duration?: number }> => {
    return new Promise((resolve, reject) => {
      const video = document.createElement("video");
      const url = URL.createObjectURL(file);
      
      video.preload = "metadata";
      video.src = url;
      
      video.onloadedmetadata = () => {
        // Create a canvas to capture a frame
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext("2d");
        
        // Seek to 1 second or middle of video for thumbnail
        video.currentTime = Math.min(1, video.duration / 2);
        
        video.onseeked = () => {
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const thumbnail = canvas.toDataURL("image/jpeg");
            URL.revokeObjectURL(url);
            resolve({ 
              preview: thumbnail,
              duration: video.duration 
            });
          } else {
            URL.revokeObjectURL(url);
            reject(new Error("Failed to create canvas context"));
          }
        };
      };
      
      video.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Failed to load video"));
      };
    });
  };

  const processFiles = useCallback(
    async (fileList: FileList) => {
      const fileArray = Array.from(fileList);
      
      // Check max files limit
      if (files.length + fileArray.length > maxFiles) {
        setError(`Maximum ${maxFiles} files allowed`);
        return;
      }

      setError(null);

      const newFiles: UploadedFile[] = [];

      for (const file of fileArray) {
        const validationError = validateFile(file);
        if (validationError) {
          setError(validationError);
          continue;
        }

        try {
          const { preview, duration } = await createPreview(file);
          const id = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

          // Create a blob URL for the video
          const videoUrl = URL.createObjectURL(file);

          newFiles.push({
            id,
            file,
            preview,
            status: "success", // Changed from "pending" - skip backend upload for voice enhancement
            duration,
            url: videoUrl,
          });

          // Save to localStorage
          transcriptStorage.save({
            id,
            fileName: file.name,
            duration,
            videoUrl,
            preview,
          });

          // Call the callback with the video information
          if (onVideoUploaded && duration) {
            onVideoUploaded(file, duration, videoUrl);
          }
        } catch (err) {
          setError(`Failed to process ${file.name}`);
        }
      }

      if (newFiles.length > 0) {
        setFiles((prev) => [...prev, ...newFiles]);
        // Skip backend upload - files are ready for voice enhancement immediately
        // Uncomment below if you want to enable backend upload + transcription:
        // newFiles.forEach((uploadFile) => {
        //   uploadFileToEndpoint(uploadFile);
        // });
      }
    },
    [files.length, maxFiles, maxSizeMB]
  );

  const enhanceAudio = async (uploadFile: UploadedFile) => {
    console.log("[enhanceAudio] ========== ENHANCEMENT STARTED ==========");
    console.log("[enhanceAudio] File:", uploadFile.file.name, "Size:", uploadFile.file.size);

    setFiles((prev) =>
      prev.map((f) =>
        f.id === uploadFile.id
          ? { ...f, enhancementStatus: "enhancing", enhancementProgress: "Extracting audio from video..." }
          : f
      )
    );

    try {
      console.log("[enhanceAudio] Starting audio extraction...");
      // Extract audio from video
      const audioFile = await extractAudioFromVideo(uploadFile.file);
      console.log("[enhanceAudio] Audio extracted successfully:", audioFile.name, audioFile.size);

      // Create Adobe client and enhance
      console.log("[enhanceAudio] Creating Adobe Voice Enhancer client...");
      const enhancer = new AdobeVoiceEnhancer();

      console.log("[enhanceAudio] Starting Adobe enhancement process...");
      const enhancedBlob = await enhancer.enhance(audioFile, (message) => {
        console.log("[enhanceAudio] Progress update:", message);
        setFiles((prev) =>
          prev.map((f) =>
            f.id === uploadFile.id ? { ...f, enhancementProgress: message } : f
          )
        );
      });

      console.log("[enhanceAudio] Enhancement complete! Blob size:", enhancedBlob.size);

      // Save to server (public/audios directory)
      console.log("[enhanceAudio] Saving to server...");
      const saveFormData = new FormData();
      const enhancedFilename = `${uploadFile.file.name.replace(/\.[^/.]+$/, "")}_enhanced.wav`;
      saveFormData.append('file', enhancedBlob, enhancedFilename);
      saveFormData.append('filename', enhancedFilename);

      const saveResponse = await fetch('/api/save-audio', {
        method: 'POST',
        body: saveFormData,
      });

      if (!saveResponse.ok) {
        throw new Error('Failed to save enhanced audio to server');
      }

      const { url: publicUrl } = await saveResponse.json();
      console.log("[enhanceAudio] Saved to:", publicUrl);

      // Trigger download
      console.log("[enhanceAudio] Triggering download...");
      const a = document.createElement("a");
      a.href = publicUrl;
      a.download = enhancedFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      setFiles((prev) =>
        prev.map((f) =>
          f.id === uploadFile.id
            ? {
                ...f,
                enhancementStatus: "enhanced",
                enhancedAudioUrl: publicUrl, // Store public URL instead of blob URL
                enhancementProgress: undefined,
              }
            : f
        )
      );

      // Notify parent component that audio enhancement is complete
      if (onAudioEnhanced) {
        onAudioEnhanced(uploadFile.id, publicUrl);
      }

      console.log("[enhanceAudio] ========== ENHANCEMENT SUCCESS ==========");
    } catch (error) {
      console.error("[enhanceAudio] ========== ENHANCEMENT FAILED ==========");
      console.error("[enhanceAudio] Enhancement error:", error);
      setFiles((prev) =>
        prev.map((f) =>
          f.id === uploadFile.id
            ? {
                ...f,
                enhancementStatus: "error",
                enhancementProgress: undefined,
              }
            : f
        )
      );

      if (error instanceof VoiceEnhancementError) {
        setError(`Voice enhancement failed: ${error.message}`);
      } else {
        setError(`Failed to enhance audio: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  };

  const transcribeVideo = async (uploadFile: UploadedFile) => {
    setFiles((prev) =>
      prev.map((f) =>
        f.id === uploadFile.id
          ? { ...f, status: "transcribing", transcriptProgress: "Uploading to AssemblyAI..." }
          : f
      )
    );

    try {
      const formData = new FormData();
      formData.append("file", uploadFile.file);

      setFiles((prev) =>
        prev.map((f) =>
          f.id === uploadFile.id
            ? { ...f, transcriptProgress: "Transcribing audio..." }
            : f
        )
      );

      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Transcription failed: ${response.statusText}`);
      }

      const transcriptData: TranscriptData = await response.json();

      // Save transcript to localStorage
      transcriptStorage.updateTranscript(uploadFile.id, transcriptData);

      // Call the callback with transcript data
      if (onTranscriptReady) {
        onTranscriptReady(uploadFile.id, transcriptData);
      }

      setFiles((prev) =>
        prev.map((f) =>
          f.id === uploadFile.id
            ? {
                ...f,
                status: "success",
                transcript: transcriptData,
                transcriptProgress: undefined,
              }
            : f
        )
      );
    } catch (error) {
      console.error("Transcription error:", error);
      setFiles((prev) =>
        prev.map((f) =>
          f.id === uploadFile.id
            ? {
                ...f,
                status: "error",
                transcriptProgress: undefined,
              }
            : f
        )
      );
      setError(`Failed to transcribe ${uploadFile.file.name}`);
    }
  };

  // Disabled backend upload - kept for future use if needed
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const uploadFileToEndpoint = async (uploadFile: UploadedFile) => {
    setFiles((prev) =>
      prev.map((f) =>
        f.id === uploadFile.id ? { ...f, status: "uploading" } : f
      )
    );

    try {
      const formData = new FormData();
      formData.append("file", uploadFile.file);

      const response = await fetch(endpoint, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Upload failed: ${response.statusText}`);
      }

      const data = await response.json();

      setFiles((prev) =>
        prev.map((f) =>
          f.id === uploadFile.id
            ? { ...f, status: "success", url: data.url || data.file_url || uploadFile.preview }
            : f
        )
      );

      // Start transcription after successful upload
      transcribeVideo(uploadFile);
    } catch (error) {
      setFiles((prev) =>
        prev.map((f) =>
          f.id === uploadFile.id ? { ...f, status: "error" } : f
        )
      );
      setError(`Failed to upload ${uploadFile.file.name}`);
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const droppedFiles = e.dataTransfer.files;
    if (droppedFiles.length > 0) {
      processFiles(droppedFiles);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files;
    if (selectedFiles && selectedFiles.length > 0) {
      processFiles(selectedFiles);
    }
    // Reset input to allow selecting the same file again
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemoveFile = (id: string) => {
    // Delete from localStorage
    transcriptStorage.delete(id);
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const formatStorageSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleClearAll = () => {
    if (confirm("Clear all stored videos and transcripts?")) {
      transcriptStorage.clear();
      setFiles([]);
    }
  };

  const handleUploadToBackend = async () => {
    if (files.length === 0) {
      setError("No files to upload");
      return;
    }

    setIsUploading(true);
    setError(null);
    setUploadProgress(0);

    try {
      console.log("[Upload] Starting backend upload for", files.length, "files");

      // Get actual File objects from uploaded files
      const fileObjects = files.map(f => f.file).filter(f => f.size > 0);

      if (fileObjects.length === 0) {
        throw new Error("No valid files to upload");
      }

      // Reset all files to uploading status
      setFiles((prev) =>
        prev.map((f) => ({
          ...f,
          status: "uploading",
          uploadProgress: 0,
          uploadMessage: "Preparing...",
        }))
      );

      const editData = await uploadVideosForEditing(
        fileObjects,
        (progress, message) => {
          setUploadProgress(progress);
          setUploadMessage(message);
          console.log(`[Upload] ${(progress * 100).toFixed(0)}%: ${message}`);
        },
        (fileProgress: FileUploadProgress[]) => {
          // Update individual file progress
          setFiles((prev) => {
            const updated = [...prev];
            fileProgress.forEach((fp) => {
              const index = updated.findIndex((f) => f.file.name === fp.fileName);
              if (index !== -1) {
                updated[index] = {
                  ...updated[index],
                  uploadProgress: fp.progress,
                  uploadMessage: fp.message,
                  status: fp.status === 'complete' ? 'success' : fp.status === 'error' ? 'error' : 'uploading',
                };
              }
            });
            return updated;
          });
        }
      );

      console.log("[Upload] Backend processing complete, updating editor...");
      console.log("[Upload] EditData:", editData);

      // Convert EditData to Zustand store format
      const zustandClips = editData.layers
        .flatMap(layer => {
          console.log('[Upload] Processing layer:', layer.id, 'with', layer.clips?.length || 0, 'clips');
          return (layer.clips || []).map(clip => ({
            ...clip,
            layerId: layer.id, // Add layer ID for debugging
          }));
        })
        .map(clip => ({
          id: clip.id,
          segmentId: clip.segmentId,
          src: clip.src || '',
          sourceStart: clip.src ? 0 : (clip.sourceStart || 0),
          sourceEnd: clip.src ? (clip.timelineEnd - clip.timelineStart) : (clip.sourceEnd || 0),
          timelineStart: clip.timelineStart,
          timelineEnd: clip.timelineEnd,
          layer: clip.layer || 'main',
          zIndex: clip.zIndex || 0,
        }));

      console.log('[Upload] Converted clips:', zustandClips.map(c => ({
        id: c.id,
        layer: c.layer,
        timelineStart: c.timelineStart,
        timelineEnd: c.timelineEnd,
      })));

      const zustandSegments = (editData.segments || []).map(seg => {
        // Map words to Zustand format (includes sourceStart/sourceEnd)
        const zustandWords = (seg.words || []).map((w: any) => ({
          text: w.text,
          start: w.start, // timeline position
          end: w.end,
          sourceStart: w.sourceStart || w.start, // source video position
          sourceEnd: w.sourceEnd || w.end,
          speaker: w.speaker,
        }));

        return {
          id: seg.id,
          text: seg.text || '',
          words: zustandWords,
          startTime: seg.timelineStart || 0,
          endTime: seg.timelineEnd || (seg.sourceEnd - seg.sourceStart),
          sourceVideo: seg.src,
          sourceStart: seg.sourceStart,
          sourceEnd: seg.sourceEnd,
          clipId: seg.clipId || seg.id,
          thumbnails: seg.thumbnails,
        };
      });

      console.log('[Upload] Updating Zustand store with:', {
        clips: zustandClips.length,
        segments: zustandSegments.length,
        duration: editData.duration,
      });

      // Update Zustand store directly
      useEditorStore.setState({
        clips: zustandClips,
        segments: zustandSegments,
        duration: editData.duration,
      });

      // Also update EditorContext (for effects layers, etc.)
      setEditData(editData);

      console.log("[Upload] Upload successful! Store and context updated.");
      setUploadMessage("Upload complete! Videos ready to edit.");

      // Mark all files as success
      setFiles((prev) =>
        prev.map((f) => ({
          ...f,
          status: "success",
          uploadProgress: 1.0,
          uploadMessage: "Complete!",
        }))
      );

      // Close modal after a brief delay
      setTimeout(() => {
        if (onClose) {
          onClose();
        }
      }, 1500);
    } catch (err) {
      console.error("[Upload] Upload failed:", err);
      setError(err instanceof Error ? err.message : "Upload failed");

      // Mark all files as error
      setFiles((prev) =>
        prev.map((f) => ({
          ...f,
          status: "error",
          uploadMessage: "Upload failed",
        }))
      );
    } finally {
      setIsUploading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" data-modal="video-upload">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      
      {/* Modal Content */}
      <div className="relative bg-[#0f0f0f] border border-gray-700 rounded-lg shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700 bg-[#1a1a1a]">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-medium text-gray-300">Upload Videos</h2>
            <div className="text-xs text-gray-500">
              Storage: {formatStorageSize(storageSize)}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {files.length > 0 && (
              <button
                onClick={handleClearAll}
                className="text-xs text-gray-400 hover:text-red-400 transition-colors px-3 py-1 rounded hover:bg-gray-800/40"
                title="Clear all videos"
              >
                Clear All
              </button>
            )}
            {onClose && (
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-300 transition-colors p-1 rounded hover:bg-gray-800/40"
                aria-label="Close"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {/* Upload Area */}
          <div
            className={`
              relative border-2 border-dashed rounded p-12 transition-all
              ${isDragging ? "border-[#3a8ba5] bg-[#3a8ba5]/10" : "border-gray-700 bg-[#1a1a1a] hover:border-gray-600"}
            `}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {error && (
          <div className="absolute top-4 left-4 bg-red-500/90 backdrop-blur-sm text-white px-4 py-2 rounded text-sm z-10 border border-red-400/40">
            {error}
          </div>
        )}

        <div className="text-center mb-8">
          <p className="text-gray-300 text-lg font-medium">or drop your files</p>
        </div>

        <div className="flex justify-center gap-4 flex-wrap">
          <button
            onClick={handleUploadClick}
            className="flex items-center gap-2 px-6 py-3 bg-[#3a8ba5]/20 border border-[#3a8ba5]/40 rounded hover:bg-[#3a8ba5]/30 transition-all text-[#3a8ba5] font-medium"
          >
            <svg
              className="w-5 h-5 text-white"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
              />
            </svg>
            <span className="text-white">Upload files</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            multiple
            onChange={handleFileInput}
            className="hidden"
          />
        </div>
      </div>

      {/* File Gallery */}
      {files.length > 0 && (
        <div className="mt-8">
          <h3 className="text-sm font-medium text-gray-300 mb-4">
            Uploaded Videos ({files.length}/{maxFiles})
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {files.map((uploadFile) => (
              <div
                key={uploadFile.id}
                className="relative group aspect-video rounded overflow-hidden border border-gray-800 bg-[#1a1a1a] hover:border-gray-700 transition-colors"
              >
                <img
                  src={uploadFile.preview}
                  alt={uploadFile.file.name}
                  className="w-full h-full object-cover"
                />
                
                {/* Play Icon Overlay */}
                <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-0 group-hover:bg-opacity-30 transition-all">
                  <svg
                    className="w-12 h-12 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </div>
                
                {/* Duration Badge */}
                {uploadFile.duration && (
                  <div className="absolute bottom-12 right-2 bg-black bg-opacity-75 text-white text-xs px-2 py-1 rounded">
                    {formatDuration(uploadFile.duration)}
                  </div>
                )}
                
                {/* Status Overlay */}
                {uploadFile.status === "uploading" && (
                  <div className="absolute inset-0 bg-[#0f0f0f]/90 backdrop-blur-sm flex flex-col items-center justify-center p-3 gap-2">
                    <div className="text-gray-300 text-xs text-center font-medium">
                      {uploadFile.uploadMessage || "Uploading..."}
                    </div>
                    {/* Progress bar */}
                    <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
                      <div
                        className="h-full bg-[#3a8ba5] transition-all duration-300"
                        style={{ width: `${(uploadFile.uploadProgress ?? 0) * 100}%` }}
                      />
                    </div>
                    <div className="text-gray-500 text-[10px] font-mono">
                      {((uploadFile.uploadProgress ?? 0) * 100).toFixed(0)}%
                    </div>
                  </div>
                )}

                {uploadFile.status === "transcribing" && (
                  <div className="absolute inset-0 bg-[#0f0f0f]/90 backdrop-blur-sm flex flex-col items-center justify-center p-3 gap-2">
                    <div className="text-gray-300 text-xs text-center font-medium">
                      {uploadFile.transcriptProgress || "Transcribing..."}
                    </div>
                    {/* Progress bar */}
                    <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
                      <div className="h-full bg-[#3a8ba5] animate-pulse" style={{ width: "100%" }} />
                    </div>
                  </div>
                )}

                {uploadFile.status === "error" && (
                  <div className="absolute inset-0 bg-red-500 bg-opacity-75 flex items-center justify-center">
                    <div className="text-white text-sm text-center px-2">Error</div>
                  </div>
                )}

                {uploadFile.status === "success" && (
                  <div className="absolute top-2 left-2 bg-green-500 rounded-full p-1">
                    <svg
                      className="w-4 h-4 text-white"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  </div>
                )}

                {/* Enhance Audio Button */}
                {uploadFile.status === "success" && uploadFile.enhancementStatus !== "enhancing" && (
                  <button
                    onClick={() => enhanceAudio(uploadFile)}
                    className="absolute top-2 left-2 bg-purple-500/90 backdrop-blur-sm text-white rounded-full p-1.5 hover:bg-purple-600 transition-colors shadow-lg z-10"
                    title={uploadFile.enhancementStatus === "enhanced" ? "Audio enhanced" : "Enhance audio"}
                    disabled={uploadFile.enhancementStatus === "enhanced"}
                  >
                    {uploadFile.enhancementStatus === "enhanced" ? (
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        strokeWidth={2.5}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                    ) : (
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        strokeWidth={2.5}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
                        />
                      </svg>
                    )}
                  </button>
                )}

                {/* Enhancement Progress Overlay */}
                {uploadFile.enhancementStatus === "enhancing" && (
                  <div className="absolute inset-0 bg-purple-900/90 backdrop-blur-sm flex flex-col items-center justify-center p-3 gap-2 z-20">
                    <div className="text-gray-200 text-xs text-center font-medium">
                      {uploadFile.enhancementProgress || "Enhancing audio..."}
                    </div>
                    {/* Progress bar */}
                    <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
                      <div className="h-full bg-purple-400 animate-pulse" style={{ width: "100%" }} />
                    </div>
                  </div>
                )}

                {/* Remove Button (X) */}
                <button
                  onClick={() => handleRemoveFile(uploadFile.id)}
                  className="absolute top-2 right-2 bg-red-500/90 backdrop-blur-sm text-white rounded-full p-1.5 hover:bg-red-600 transition-colors shadow-lg z-10"
                  title="Remove file"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    strokeWidth={2.5}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>

                {/* File Name and Transcript */}
                <div className="absolute bottom-0 left-0 right-0 bg-black/80 backdrop-blur-sm text-white text-xs">
                  <div className="p-2 border-b border-gray-600 truncate font-medium">
                    {uploadFile.file.name}
                  </div>
                  {uploadFile.transcript && (
                    <div className="p-2 max-h-16 overflow-hidden text-gray-300 leading-tight">
                      <div className="line-clamp-3">
                        {uploadFile.transcript.text}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Footer with Upload Button */}
      {files.length > 0 && (
        <div className="border-t border-gray-700 px-6 py-4 bg-[#1a1a1a]">
          <div className="flex items-center justify-between gap-4">
            <div className="flex-1">
              {isUploading && uploadMessage && (
                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <div className="text-sm text-gray-400 mb-1.5">{uploadMessage}</div>
                    <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
                      <div
                        className="h-full bg-[#3a8ba5] transition-all duration-300"
                        style={{ width: `${uploadProgress * 100}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-xs text-gray-500 font-mono min-w-[3rem] text-right">
                    {(uploadProgress * 100).toFixed(0)}%
                  </div>
                </div>
              )}
            </div>
            <button
              onClick={handleUploadToBackend}
              disabled={isUploading || files.length === 0}
              className="px-6 py-2.5 bg-[#3a8ba5]/20 hover:bg-[#3a8ba5]/30 disabled:bg-gray-800/40 disabled:cursor-not-allowed text-[#3a8ba5] disabled:text-gray-600 border border-[#3a8ba5]/40 disabled:border-gray-700 rounded font-medium transition-colors flex items-center gap-2"
            >
              {isUploading ? (
                <>
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span>Uploading...</span>
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                  <span>Upload to Backend</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
        </div>
      </div>
    </div>
  );
}

