"use client";

import { LivePlayerProvider, TimelineProvider, TwickStudio } from "@twick/studio";
import { INITIAL_TIMELINE_DATA } from "@/lib/data";
import "@twick/studio/dist/studio.css";
import VideoEditor from "@twick/video-editor";
const VIDEO_SIZE = {
  width: 720,
  height: 1280,
};

export default function Studio() {
  return (
    <LivePlayerProvider>
      <TimelineProvider initialData={INITIAL_TIMELINE_DATA} contextId={"studio"}>
      {/* <VideoEditor
          editorConfig={{
            canvasMode: true,
            videoProps: { width: 720, height: 1280 }
          }}
        /> */}
        <TwickStudio
          studioConfig={{
            videoProps: { width: VIDEO_SIZE.width, height: VIDEO_SIZE.height },
          }}
        />
      </TimelineProvider>
    </LivePlayerProvider>
  );
}