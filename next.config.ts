import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  async rewrites() {
    // Static gift pages in public/: Ashley's Secret Santa storybook, the same
    // story as a VR movie, and Gretchen's holiday card (one self-contained
    // HTML file).
    return [
      { source: "/secretsanta", destination: "/secretsanta/index.html" },
      { source: "/secretsanta-vr", destination: "/secretsanta-vr/index.html" },
      { source: "/gretchens-world", destination: "/gretchens-world/index.html" },
    ];
  },
  async redirects() {
    return [
      {
        source: "/projects/personal-website-publishing-system",
        destination: "/projects/personal-website",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
