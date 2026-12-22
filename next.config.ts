import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
  // font file read at runtime by the share-preview image
  outputFileTracingIncludes: {
    "/clips/**": ["./assets/BigShouldersDisplay-900.woff"],
    // The video converter binary ships only with the endpoint that uses it.
    "/api/hooks/fast-video": ["./node_modules/ffmpeg-static/ffmpeg"],
  },
  serverExternalPackages: ["ffmpeg-static"],
};

export default nextConfig;
