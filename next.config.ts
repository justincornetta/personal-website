import type { NextConfig } from "next";

const CLINIC_TRACKER = process.env.CLINIC_TRACKER_URL ?? "https://stim-dashboard.vercel.app";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  async rewrites() {
    // Static gift pages in public/: Ashley's Secret Santa storybook, the same
    // story as a VR movie, and Gretchen's holiday card (one self-contained
    // HTML file) with its VR version.
    //
    // The TMS clinic tracker is a separate Vercel project, stim-dashboard. Its
    // scripts and styles are served under its own -assets path.
    return [
      { source: "/tms-clinic-tracker", destination: `${CLINIC_TRACKER}/` },
      { source: "/tms-clinic-tracker-assets/:path+", destination: `${CLINIC_TRACKER}/tms-clinic-tracker-assets/:path+` },
      { source: "/secretsanta", destination: "/secretsanta/index.html" },
      { source: "/secretsanta-vr", destination: "/secretsanta-vr/index.html" },
      { source: "/gretchens-world", destination: "/gretchens-world/index.html" },
      { source: "/gretchens-world-vr", destination: "/gretchens-world-vr/index.html" },
    ];
  },
  async redirects() {
    return [
      {
        source: "/projects/personal-website-publishing-system",
        destination: "/projects/personal-website",
        permanent: true,
      },
      // The first address of Gretchen's World VR. Short enough to type in a headset.
      { source: "/vr", destination: "/gretchens-world-vr", permanent: false },
    ];
  },
};

export default nextConfig;
