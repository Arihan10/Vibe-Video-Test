"use client";

import { useState } from "react";
import { LivePlayerProvider, TimelineProvider, TwickStudio } from "@twick/studio";
import { INITIAL_TIMELINE_DATA } from "@/lib/data";
import "@twick/studio/dist/studio.css";
import VideoUpload from "./VideoUpload";

const VIDEO_SIZE = {
  width: 720,
  height: 1280,
};

export default function Studio() {
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(true);

  return (
    <>
      <LivePlayerProvider>
        <TimelineProvider initialData={INITIAL_TIMELINE_DATA} contextId={"studio"}>
          <TwickStudio
            studioConfig={{
              videoProps: { width: VIDEO_SIZE.width, height: VIDEO_SIZE.height },
            }}
          />
        </TimelineProvider>
      </LivePlayerProvider>
      
      <VideoUpload 
        endpoint="/api/v1/videos"
        maxFiles={10}
        maxSizeMB={500}
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
      />
    </>
  );
}