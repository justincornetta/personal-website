import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  async rewrites() {
    // Static gift pages in public/: Ashley's Secret Santa storybook and
    // Gretchen's holiday card (one self-contained HTML file). Gretchen's World
    // VR also answers at /vr, which is short enough to type in a headset.
    return [
      { source: "/secretsanta", destination: "/secretsanta/index.html" },
      { source: "/gretchens-world", destination: "/gretchens-world/index.html" },
      { source: "/gretchens-world-vr", destination: "/gretchens-world-vr/index.html" },
      { source: "/vr", destination: "/gretchens-world-vr/index.html" },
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
