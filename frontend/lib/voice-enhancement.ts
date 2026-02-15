/**
 * Adobe Voice Enhancement Client - Frontend
 * Directly calls Adobe's podcast.adobe.com API from the browser
 */

interface UploadInfo {
  signed_id: string;
  upload_url: string;
  headers: Record<string, string>;
}

interface EnhancementJob {
  id: string;
  track_name: string;
  enhance_speech_audio_url: string | null;
  duration: number | null;
  model_version: string;
}

export class VoiceEnhancementError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VoiceEnhancementError";
  }
}

export class AdobeVoiceEnhancer {
  // No longer needs bearer token - using Next.js API routes as proxy
  constructor() {}

  private headers(): Record<string, string> {
    return {
      "content-type": "application/json",
      accept: "application/json",
    };
  }

  private async calculateMD5(file: File): Promise<{ checksum: string; byteSize: number }> {
    console.log(`[VoiceEnhancer] Calculating MD5 for file: ${file.name} (${file.size} bytes)`);
    const CryptoJS = await import('crypto-js');
    const arrayBuffer = await file.arrayBuffer();

    // Convert ArrayBuffer to WordArray for crypto-js
    const wordArray = CryptoJS.lib.WordArray.create(arrayBuffer as Uint8Array);
    const hash = CryptoJS.MD5(wordArray);
    const base64Hash = hash.toString(CryptoJS.enc.Base64);

    console.log(`[VoiceEnhancer] MD5 calculated: ${base64Hash.substring(0, 20)}...`);

    return {
      checksum: base64Hash,
      byteSize: file.size,
    };
  }

  private async requestUpload(filename: string, file: File): Promise<UploadInfo> {
    console.log(`[VoiceEnhancer] Requesting upload URL for: ${filename}`);
    const { checksum, byteSize } = await this.calculateMD5(file);

    const url = `/api/adobe/upload-request`;
    const body = {
      filename,
      checksum,
      byteSize,
    };

    console.log(`[VoiceEnhancer] POST ${url}`, { body });
    const response = await fetch(url, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(body),
    });

    console.log(`[VoiceEnhancer] Upload request response: ${response.status}`);
    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[VoiceEnhancer] Upload request failed:`, errorText);
      throw new VoiceEnhancementError(`Upload request failed: ${response.statusText}`);
    }

    const data = await response.json();
    console.log(`[VoiceEnhancer] Got signed_id: ${data.signed_id?.substring(0, 20)}...`);

    return {
      signed_id: data.signed_id,
      upload_url: data.direct_upload.url,
      headers: data.direct_upload.headers,
    };
  }

  private async uploadToS3(file: File, uploadInfo: UploadInfo): Promise<void> {
    console.log(`[VoiceEnhancer] Uploading ${file.size} bytes to S3 via proxy...`);

    // Use Next.js API route to proxy S3 upload (bypass CORS)
    const formData = new FormData();
    formData.append('file', file);
    formData.append('uploadUrl', uploadInfo.upload_url);
    formData.append('headers', JSON.stringify(uploadInfo.headers));

    const response = await fetch('/api/adobe/s3-upload', {
      method: 'POST',
      body: formData,
    });

    console.log(`[VoiceEnhancer] S3 upload response: ${response.status}`);
    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[VoiceEnhancer] S3 upload failed:`, errorText);
      throw new VoiceEnhancementError(`S3 upload failed: ${response.statusText}`);
    }

    console.log(`[VoiceEnhancer] S3 upload complete`);
  }

  private async createEnhancementJob(
    trackName: string,
    signedId: string,
    modelVersion: string = "v2"
  ): Promise<string> {
    const url = `/api/adobe/create-job`;
    const jobId = crypto.randomUUID();

    const body = {
      id: jobId,
      trackName,
      modelVersion,
      signedId,
    };

    console.log(`[VoiceEnhancer] Creating enhancement job: ${jobId}`, { trackName, modelVersion });
    const response = await fetch(url, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(body),
    });

    console.log(`[VoiceEnhancer] Job creation response: ${response.status}`);
    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[VoiceEnhancer] Job creation failed:`, errorText);
      throw new VoiceEnhancementError(`Job creation failed: ${response.statusText}`);
    }

    const data = await response.json();
    console.log(`[VoiceEnhancer] Job created successfully: ${data.id}`);
    return data.id;
  }

  private async getJobStatus(jobId: string): Promise<EnhancementJob> {
    const url = `/api/adobe/job-status/${jobId}`;

    const response = await fetch(url, {
      method: "GET",
      headers: this.headers(),
    });

    if (!response.ok) {
      console.error(`[VoiceEnhancer] Status fetch failed: ${response.status}`);
      throw new VoiceEnhancementError(`Status fetch failed: ${response.statusText}`);
    }

    const data = await response.json();
    const isComplete = !!data.enhance_speech_audio_url;
    console.log(`[VoiceEnhancer] Job status: ${isComplete ? 'COMPLETE' : 'PROCESSING'}`);

    return {
      id: data.id,
      track_name: data.track_name,
      enhance_speech_audio_url: data.enhance_speech_audio_url,
      duration: data.duration,
      model_version: data.model_version,
    };
  }

  private async getDownloadUrl(enhancedAudioPath: string): Promise<string> {
    const url = `/api/adobe/download-url`;
    console.log(`[VoiceEnhancer] Getting download URL from: ${enhancedAudioPath}`);

    const response = await fetch(url, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ audioPath: enhancedAudioPath }),
    });

    console.log(`[VoiceEnhancer] Download URL response: ${response.status}`);
    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[VoiceEnhancer] Failed to get download URL:`, errorText);
      throw new VoiceEnhancementError(`Failed to get download URL: ${response.statusText}`);
    }

    const data = await response.json();
    console.log(`[VoiceEnhancer] Got S3 URL: ${data.url?.substring(0, 60)}...`);
    return data.url;
  }

  private async downloadEnhancedAudio(s3Url: string): Promise<Blob> {
    console.log(`[VoiceEnhancer] Downloading enhanced audio from S3 via proxy...`);

    // Use Next.js API route to proxy S3 download (bypass CORS)
    const response = await fetch('/api/adobe/s3-download', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ s3Url }),
    });

    console.log(`[VoiceEnhancer] S3 download response: ${response.status}`);
    if (!response.ok) {
      console.error(`[VoiceEnhancer] Download failed: ${response.status}`);
      throw new VoiceEnhancementError(`Download failed: ${response.statusText}`);
    }

    const blob = await response.blob();
    console.log(`[VoiceEnhancer] Downloaded ${blob.size} bytes (${(blob.size / 1024 / 1024).toFixed(2)} MB)`);
    return blob;
  }

  /**
   * Complete enhancement flow: upload → create job → poll → download
   */
  async enhance(
    file: File,
    onProgress?: (message: string) => void,
    pollIntervalMs: number = 2000,
    maxWaitMs: number = 300000
  ): Promise<Blob> {
    console.log(`[VoiceEnhancer] ========== Starting enhancement flow ==========`);
    console.log(`[VoiceEnhancer] File: ${file.name}, Size: ${(file.size / 1024 / 1024).toFixed(2)} MB`);

    onProgress?.("Requesting upload URL...");
    const uploadInfo = await this.requestUpload(file.name, file);

    onProgress?.("Uploading to S3...");
    await this.uploadToS3(file, uploadInfo);

    onProgress?.("Creating enhancement job...");
    const jobId = await this.createEnhancementJob(file.name, uploadInfo.signed_id);

    onProgress?.("Waiting for enhancement to complete...");
    const startTime = Date.now();
    let pollCount = 0;

    while (true) {
      pollCount++;
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      console.log(`[VoiceEnhancer] Polling job status (attempt ${pollCount}, ${elapsed}s elapsed)...`);

      const job = await this.getJobStatus(jobId);

      if (job.enhance_speech_audio_url) {
        console.log(`[VoiceEnhancer] Enhancement complete after ${elapsed}s (${pollCount} polls)`);

        onProgress?.("Getting download URL...");
        const s3Url = await this.getDownloadUrl(job.enhance_speech_audio_url);

        onProgress?.("Downloading enhanced audio...");
        const blob = await this.downloadEnhancedAudio(s3Url);

        console.log(`[VoiceEnhancer] ========== Enhancement flow complete ==========`);
        return blob;
      }

      if (Date.now() - startTime > maxWaitMs) {
        console.error(`[VoiceEnhancer] Enhancement timed out after ${(maxWaitMs / 1000).toFixed(0)}s`);
        throw new VoiceEnhancementError("Enhancement timed out");
      }

      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
  }
}

/**
 * Extract audio from video file using Web APIs
 */
export async function extractAudioFromVideo(videoFile: File): Promise<File> {
  console.log(`[extractAudio] Starting audio extraction from: ${videoFile.name}`);
  console.log(`[extractAudio] Video size: ${(videoFile.size / 1024 / 1024).toFixed(2)} MB`);

  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const videoUrl = URL.createObjectURL(videoFile);

    video.src = videoUrl;
    video.preload = "metadata";

    video.onloadedmetadata = async () => {
      console.log(`[extractAudio] Video loaded: ${video.duration.toFixed(2)}s duration`);

      try {
        const audioContext = new AudioContext();
        const audioElement = new Audio(videoUrl);
        const source = audioContext.createMediaElementSource(audioElement);
        const destination = audioContext.createMediaStreamDestination();

        source.connect(destination);

        const mediaRecorder = new MediaRecorder(destination.stream, {
          mimeType: "audio/webm",
        });

        const chunks: Blob[] = [];

        mediaRecorder.ondataavailable = (e) => {
          if (e.data.size > 0) {
            chunks.push(e.data);
            console.log(`[extractAudio] Received audio chunk: ${e.data.size} bytes`);
          }
        };

        mediaRecorder.onstop = () => {
          const audioBlob = new Blob(chunks, { type: "audio/webm" });
          const audioFile = new File(
            [audioBlob],
            videoFile.name.replace(/\.[^/.]+$/, ".webm"),
            { type: "audio/webm" }
          );
          console.log(`[extractAudio] Extraction complete: ${audioFile.name}, ${(audioFile.size / 1024 / 1024).toFixed(2)} MB`);
          URL.revokeObjectURL(videoUrl);
          resolve(audioFile);
        };

        console.log(`[extractAudio] Starting MediaRecorder...`);
        mediaRecorder.start();
        audioElement.play();

        audioElement.onended = () => {
          console.log(`[extractAudio] Audio playback ended, stopping recorder...`);
          mediaRecorder.stop();
          audioContext.close();
        };
      } catch (err) {
        console.error(`[extractAudio] Error during extraction:`, err);
        URL.revokeObjectURL(videoUrl);
        reject(err);
      }
    };

    video.onerror = () => {
      console.error(`[extractAudio] Failed to load video`);
      URL.revokeObjectURL(videoUrl);
      reject(new Error("Failed to load video for audio extraction"));
    };
  });
}
