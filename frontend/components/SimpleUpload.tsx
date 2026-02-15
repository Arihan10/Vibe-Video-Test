"use client";

import { useState, useRef } from "react";
import { useEditorStore } from "@/stores/editorStore";
import type { BackendResponse } from "@/lib/data-loader";
import { setFileUrlsFromFiles, clearFileUrls } from "@/lib/file-mapping";

const BACKEND_URL = 'http://localhost:8000';
const USE_DEV_MODE = process.env.NEXT_PUBLIC_USE_DEV_MODE === 'true';

// Import static backend response for dev mode
import staticBackendResponse from '@/lib/backend_response.json';

export default function SimpleUpload() {
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadFromBackendResponse = useEditorStore(state => state.loadFromBackendResponse);
  const fileUrlMapRef = useRef<Map<string, string>>(new Map());

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    setIsUploading(true);
    setError(null);
    setProgress(0);
    setMessage('Preparing upload...');

    try {
      // Clear previous file mappings
      clearFileUrls();

      // Convert FileList to Array
      const fileArray = Array.from(files);

      // Create blob URLs for the files and store mappings
      setFileUrlsFromFiles(fileArray);

      // Create FormData with all files
      const formData = new FormData();
      fileArray.forEach(file => {
        formData.append('files', file);
      });

      setProgress(10);
      setMessage('Uploading videos to backend...');

      let backendResponse: BackendResponse;

      if (USE_DEV_MODE) {
        // Dev mode: Use static backend response
        console.log('📋 DEV MODE: Using static backend_response.json');
        await new Promise(resolve => setTimeout(resolve, 1000)); // Simulate network delay
        setProgress(50);
        setMessage('Processing videos (dev mode)...');
        backendResponse = staticBackendResponse as BackendResponse;
      } else {
        // Production mode: Upload to backend
        try {
          const response = await fetch(`http://localhost:8000/api/edit`, {
            method: 'POST',
            body: formData,
          });

          if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Upload failed: ${errorText}`);
          }

          setProgress(50);
          setMessage('Processing videos...');

          backendResponse = await response.json();

          // ============================================================================
          // LOG BACKEND RESPONSE IMMEDIATELY
          // ============================================================================
          console.log('%c════════════════════════════════════════════════════════════════', 'color: lime; font-weight: bold');
          console.log('%c🎯 BACKEND RESPONSE RECEIVED (from /api/edit)', 'color: lime; font-weight: bold; font-size: 16px');
          console.log('%c════════════════════════════════════════════════════════════════', 'color: lime; font-weight: bold');
          console.log('Response Summary:');
          console.log('  - Timeline entries:', backendResponse?.sequencing?.timeline?.length || 0);
          console.log('  - Metadata results:', backendResponse?.metadata?.results?.length || 0);
          console.log('  - Successful clips:', backendResponse?.metadata?.successful || 0);
          console.log('  - Failed clips:', backendResponse?.metadata?.failed || 0);
          console.log('\n📄 Full Response JSON:');
          console.log(JSON.stringify(backendResponse, null, 2));
          console.log('%c════════════════════════════════════════════════════════════════', 'color: lime; font-weight: bold');
        } catch (fetchError) {
          console.error('Backend fetch failed:', fetchError);
          console.log('📋 Falling back to static backend_response.json');

          setProgress(50);
          setMessage('Backend unavailable - using static data...');
          await new Promise(resolve => setTimeout(resolve, 500));

          backendResponse = staticBackendResponse as BackendResponse;
        }
      }

      setProgress(80);
      setMessage('Loading into editor...');

      // Load the response into the editor store
      loadFromBackendResponse(backendResponse);

      setProgress(100);
      setMessage('Upload complete! ✅');

      // Clear after a moment
      setTimeout(() => {
        setIsUploading(false);
        setMessage('');
        setProgress(0);
      }, 2000);

    } catch (err) {
      console.error('Upload error:', err);
      setError(err instanceof Error ? err.message : 'Upload failed');
      setIsUploading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  return (
    <div className="w-full max-w-2xl mx-auto p-6">
      {USE_DEV_MODE && (
        <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
          <p className="text-sm text-yellow-800">
            <strong>Dev Mode:</strong> Using static backend_response.json (backend not required)
          </p>
        </div>
      )}

      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`
          border-2 border-dashed rounded-lg p-12 text-center transition-colors
          ${isDragging ? 'border-blue-500 bg-blue-50' : 'border-gray-300 hover:border-gray-400'}
          ${isUploading ? 'pointer-events-none opacity-50' : ''}
        `}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="video/*"
          onChange={(e) => handleFiles(e.target.files)}
          className="hidden"
        />

        {!isUploading ? (
          <div>
            <svg
              className="mx-auto h-12 w-12 text-gray-400"
              stroke="currentColor"
              fill="none"
              viewBox="0 0 48 48"
            >
              <path
                d="M28 8H12a4 4 0 00-4 4v20m32-12v8m0 0v8a4 4 0 01-4 4H12a4 4 0 01-4-4v-4m32-4l-3.172-3.172a4 4 0 00-5.656 0L28 28M8 32l9.172-9.172a4 4 0 015.656 0L28 28m0 0l4 4m4-24h8m-4-4v8m-12 4h.02"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <p className="mt-4 text-sm text-gray-600">
              Drag and drop videos here, or{' '}
              <button
                onClick={() => fileInputRef.current?.click()}
                className="text-blue-600 hover:text-blue-700 font-medium"
              >
                browse
              </button>
            </p>
            <p className="mt-2 text-xs text-gray-500">
              Upload multiple videos to process
            </p>
          </div>
        ) : (
          <div>
            <div className="mb-4">
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
            <p className="text-sm text-gray-700">{message}</p>
            <p className="text-xs text-gray-500 mt-1">{progress}%</p>
          </div>
        )}
      </div>

      {error && (
        <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-sm text-red-800 font-medium">{error}</p>
          <p className="text-xs text-red-700 mt-2">
            Tip: Make sure the backend server is running at {BACKEND_URL}, or enable dev mode in .env.local
          </p>
        </div>
      )}
    </div>
  );
}
