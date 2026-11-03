import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // react-pdf ships native-ish font/layout deps that must not be bundled.
  serverExternalPackages: ["@react-pdf/renderer"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
      },
      {
        protocol: "https",
        hostname: "*",
      },
    ],
  },
};

export default nextConfig;
