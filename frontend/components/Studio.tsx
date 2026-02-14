"use client";

import { useState } from "react";
import { INITIAL_TIMELINE_DATA } from "@/lib/data";
import VideoUpload from "./VideoUpload";

const VIDEO_SIZE = {
  width: 720,
  height: 1280,
};

export default function Studio() {
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(true);

  return (
    <>
      <div className="flex flex-col items-center justify-center min-h-screen p-8">
        <h1 className="text-3xl font-bold mb-4">Video Editor Studio</h1>
        <p className="text-gray-600 mb-8">
          Custom video editor implementation coming soon
        </p>

        <div className="border border-gray-300 rounded-lg p-4 max-w-2xl">
          <h2 className="text-xl font-semibold mb-2">Current Configuration</h2>
          <p className="text-sm text-gray-700">
            Video Size: {VIDEO_SIZE.width}x{VIDEO_SIZE.height}
          </p>
          <p className="text-sm text-gray-700 mt-2">
            Timeline Tracks: {INITIAL_TIMELINE_DATA.tracks.length}
          </p>
          <p className="text-sm text-gray-700">
            Total Elements: {INITIAL_TIMELINE_DATA.tracks.reduce((acc, track) => acc + track.elements.length, 0)}
          </p>
        </div>

        <div className="mt-8 text-sm text-gray-500">
          See TWICK_STUDIO_REMOVAL.md for implementation details
        </div>

        <button
          onClick={() => setIsUploadModalOpen(true)}
          className="mt-6 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          Upload Video
        </button>
      </div>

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