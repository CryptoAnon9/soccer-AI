import type { NextConfig } from "next";

// Usage tracking goes through our own domain (/ingest) so privacy blockers that block
// third-party trackers don't silently break counts. us.i.posthog.com or eu.i.posthog.com.
const posthogHost = (process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim() || "https://us.i.posthog.com").replace(/\/$/, "");
const posthogAssets = posthogHost.replace("://us.i.", "://us-assets.i.").replace("://eu.i.", "://eu-assets.i.");

const nextConfig: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
  // font file read at runtime by the share-preview image
  outputFileTracingIncludes: {
    "/clips/**": ["./assets/BigShouldersDisplay-900.woff"],
    // The video converter binary ships only with the endpoint that uses it.
    "/api/hooks/fast-video": ["./node_modules/ffmpeg-static/ffmpeg"],
  },
  serverExternalPackages: ["ffmpeg-static"],
  async rewrites() {
    return [
      { source: "/ingest/static/:path*", destination: `${posthogAssets}/static/:path*` },
      { source: "/ingest/:path*", destination: `${posthogHost}/:path*` },
    ];
  },
  // PostHog's API paths end in a slash; don't redirect them.
  skipTrailingSlashRedirect: true,
};

export default nextConfig;
