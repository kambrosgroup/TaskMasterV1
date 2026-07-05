import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  experimental: {
    // Enable if using server actions with Prisma
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
};

export default nextConfig;
