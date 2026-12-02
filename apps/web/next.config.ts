import type { NextConfig } from "next";

const apiOrigin = (process.env.REACHLINE_API_INTERNAL_URL || "http://127.0.0.1:8000/api/v1").replace(/\/$/, "");

const nextConfig: NextConfig = {
  turbopack: { root: process.cwd() },
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiOrigin}/:path*`,
      },
    ];
  },
};

export default nextConfig;
