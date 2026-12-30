import type { NextConfig } from "next";

const CLINIC_TRACKER = process.env.CLINIC_TRACKER_URL ?? "https://stim-dashboard.vercel.app";
const NEURONETICS_MODEL = process.env.NEURONETICS_MODEL_URL ?? "https://neuronetics-scenario-calculator.vercel.app";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  async rewrites() {
    // Static gift pages in public/: Ashley's Secret Santa storybook, the same
    // story as a VR movie, and Gretchen's holiday card (one self-contained
    // HTML file) with its VR version.
    //
    // The TMS clinic tracker is a separate Vercel project, stim-dashboard. Its
    // scripts and styles are served under its own -assets path.
    //
    // The Neuronetics financial model is also a separate Vercel project,
    // neuronetics-scenario-calculator. It has one page; its files are under
    // /neuronetics-model/ and it handles its own sign-in.
    return [
      { source: "/tms-clinic-tracker", destination: `${CLINIC_TRACKER}/` },
      { source: "/tms-clinic-tracker-assets/:path+", destination: `${CLINIC_TRACKER}/tms-clinic-tracker-assets/:path+` },
      { source: "/neuronetics-model", destination: `${NEURONETICS_MODEL}/neuronetics-model` },
      { source: "/neuronetics-model/:path+", destination: `${NEURONETICS_MODEL}/neuronetics-model/:path+` },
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
