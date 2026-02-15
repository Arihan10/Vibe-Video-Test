import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Disable Next.js dev indicator
  devIndicators: false,

  // Enable CORS headers for FFmpeg WASM (SharedArrayBuffer support)
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin",
          },
          {
            key: "Cross-Origin-Embedder-Policy",
            value: "require-corp",
          },
        ],
      },
    ];
  },

  // Webpack configuration for FFmpeg.wasm
  webpack: (config, { isServer }) => {
    // Don't bundle FFmpeg.wasm on the server
    if (isServer) {
      config.externals = config.externals || [];
      config.externals.push('@ffmpeg/ffmpeg', '@ffmpeg/util');
    }

    // Ignore node modules that FFmpeg might try to import
    config.resolve = config.resolve || {};
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      path: false,
      crypto: false,
    };

    return config;
  },
};

export default nextConfig;
