import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  skipTrailingSlashRedirect: true,
};

export default nextConfig;
