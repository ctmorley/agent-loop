import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Mark native modules as external for server-side code
  serverExternalPackages: ["dockerode", "ssh2", "cpu-features"],
};

export default nextConfig;
