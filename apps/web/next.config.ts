import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@hopp/shared"],
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.r2.dev",
      },
      {
        protocol: "https",
        hostname: "instamart-media-assets.swiggy.com",
      },
      {
        protocol: "https",
        hostname: "**.zeptonow.com",
      },
      {
        protocol: "https",
        hostname: "**.croma.com",
      },
    ],
  },
};

export default nextConfig;
