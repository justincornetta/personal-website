import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  async rewrites() {
    // The Secret Santa storybook is a static page in public/secretsanta.
    return [{ source: "/secretsanta", destination: "/secretsanta/index.html" }];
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
