/** @type {import('next').NextConfig} */

// Backend Express API — used only by server-side rewrites/proxies.
// IMPORTANT: never expose this to the browser. All client-side fetches
// must go to `/api/v1/...` (relative), which Next.js proxies here.
const API_BACKEND = process.env.API_BACKEND_URL ?? "http://localhost:4000";

const nextConfig = {
  transpilePackages: ["@bookit/ui", "@bookit/types", "@bookit/utils", "@bookit/config"],
  async rewrites() {
    return [
      // Single source of truth: the browser only ever talks to localhost:3000.
      // Next.js forwards `/api/v1/*` to the Express API server-side.
      {
        source: "/api/v1/:path*",
        destination: `${API_BACKEND}/api/v1/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;
