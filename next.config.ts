import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
  // font file read at runtime by the share-preview image
  outputFileTracingIncludes: { "/clips/**": ["./assets/BigShouldersDisplay-900.woff"] },
};

export default nextConfig;
