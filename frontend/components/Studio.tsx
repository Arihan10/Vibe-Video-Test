"use client";

import { useBrowserRenderer, type BrowserRenderConfig } from "@twick/browser-render";
import { type VideoSettings, type ProjectJSON } from "@twick/studio";
import { useEffect, useState } from "react";
import VideoEditor from "@twick/video-editor";
import { LivePlayerProvider } from "@twick/live-player";
import { TimelineProvider } from "@twick/timeline";
import { INITIAL_TIMELINE_DATA } from "@/lib/data";
import "@twick/video-editor/dist/video-editor.css";

const VIDEO_SIZE = {
  width: 720,
  height: 1280,
}

export default function Studio() {
  const { render, progress, isRendering, error, reset } = useBrowserRenderer({
    width: VIDEO_SIZE.width,
    height: VIDEO_SIZE.height,
    includeAudio: true,
    autoDownload: true,
  });

  const [showSuccess, setShowSuccess] = useState(false);

  const onExportVideo = async (project: ProjectJSON, videoSettings: VideoSettings) => {
    try {
      setShowSuccess(false);
      const variables = {
        input: {
          ...project,
          properties: {
            width: videoSettings.resolution.width || VIDEO_SIZE.width,
            height: videoSettings.resolution.height || VIDEO_SIZE.height,
            fps: videoSettings.fps || 30,
          },
        },
      } as BrowserRenderConfig['variables'];
      
      console.log("variables", JSON.stringify(variables, null, 2));
      const videoBlob = await render(variables);
      console.log("videoBlob", videoBlob);
      
      if (videoBlob) {
        setShowSuccess(true);
        setTimeout(() => setShowSuccess(false), 3000);
        return { status: true, message: "Video exported successfully!" };
      } else {
        return { status: false, message: "Video export failed" };
      }
    } catch (err) {
      console.error("Export error:", err);
      return { status: false, message: err instanceof Error ? err.message : "Unknown error" };
    }
  }

  useEffect(() => {
    console.log("progress", progress);
    console.log("isRendering", isRendering);
    console.log("error", error);
  }, [progress, isRendering, error]);

  const handleCloseError = () => {
    reset();
  };

  return (
    <>
      <LivePlayerProvider>
        <TimelineProvider
          initialData={INITIAL_TIMELINE_DATA}
          contextId={"studio"}
        >

          <VideoEditor
          editorConfig={{
            canvasMode: true,
            videoProps: { width: 720, height: 1280 }
          }}
        />
        </TimelineProvider>
      </LivePlayerProvider>

      {/* Rendering Progress Overlay */}
      {isRendering && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80">
          <div className="min-w-[300px] rounded-xl border border-neutral-800 bg-neutral-900 p-10 text-center">
            <div className="mb-5 text-lg font-bold text-white">
              Rendering Video...
            </div>
            
            {/* Progress Bar */}
            <div className="mb-4 h-2 w-full overflow-hidden rounded bg-neutral-800">
              <div
                className="h-full bg-green-500 transition-[width] duration-300 ease-in-out"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
            
            {/* Progress Percentage */}
            <div className="mb-2 text-2xl font-bold text-green-500">
              {Math.round(progress * 100)}%
            </div>
            
            <div className="text-sm text-neutral-400">
              Please wait while your video is being rendered
            </div>
          </div>
        </div>
      )}

      {/* Success Message */}
      {showSuccess && !isRendering && !error && (
        <div className="fixed right-5 top-5 z-[9999] flex items-center gap-3 rounded-lg bg-green-500 px-6 py-4 text-white shadow-lg">
          <div className="text-xl">✓</div>
          <div>
            <div className="mb-1 font-bold">Success!</div>
            <div className="text-sm">Video rendered and downloaded</div>
          </div>
        </div>
      )}

      {/* Error Overlay */}
      {error && !isRendering && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80">
          <div className="min-w-[400px] max-w-[600px] rounded-xl border border-red-500 bg-neutral-900 p-10 text-center">
            <div className="mb-4 text-5xl">
              ⚠️
            </div>
            
            <div className="mb-4 text-xl font-bold text-red-500">
              Rendering Failed
            </div>
            
            <div className="mb-6 max-h-[200px] overflow-auto rounded-lg bg-neutral-800 p-4 text-left font-mono text-sm whitespace-pre-wrap text-neutral-200">
              {error.message}
            </div>
            
            <button
              onClick={handleCloseError}
              className="rounded-md bg-red-500 px-8 py-3 text-sm font-bold text-white transition-colors hover:bg-red-600"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}