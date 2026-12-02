import type { AnchorHTMLAttributes } from "react";
import { AgentMapEmbed } from "./agent-map-embed";
import { CaseVideo } from "./case-video";
import { GalleryCarousel } from "./gallery-carousel";
import type { GalleryItem } from "@/lib/content";

type BoolProp = boolean | "true" | "false";

function toBool(value: BoolProp | undefined, fallback: boolean) {
  if (value === undefined) return fallback;
  return value === true || value === "true";
}

/**
 * Case-study and About bodies are plain Markdown (headings, lists, links),
 * styled by the `.prose-content` rules in globals.css. Bodies can also include
 * a screenshot carousel, a muted looping <Video>, and the live agent chart
 * (<MultiAgentSetup />). External links open in a new tab.
 */
export const mdxComponents = {
  ScreenshotCarousel: ({ items, title, subtitle }: { items: string; title: string; subtitle?: string }) => (
    <GalleryCarousel inline items={JSON.parse(items) as GalleryItem[]} title={title} subtitle={subtitle} />
  ),
  // MDX bodies are rendered without JS expressions, so boolean props arrive as strings ("true"/"false").
  Video: ({
    src,
    poster,
    caption,
    autoPlay,
    loop,
    muted,
    controls,
  }: {
    src: string;
    poster?: string;
    caption?: string;
    autoPlay?: BoolProp;
    loop?: BoolProp;
    muted?: BoolProp;
    controls?: BoolProp;
  }) => {
    const shouldAutoPlay = toBool(autoPlay, false);
    return (
      <CaseVideo
        className="case-video--inline"
        src={src}
        poster={poster}
        caption={caption}
        autoPlay={shouldAutoPlay}
        loop={toBool(loop, shouldAutoPlay)}
        muted={toBool(muted, true)}
        controls={toBool(controls, !shouldAutoPlay)}
      />
    );
  },
  MultiAgentSetup: ({ caption }: { caption?: string }) => <AgentMapEmbed caption={caption} />,
  a: (props: AnchorHTMLAttributes<HTMLAnchorElement>) => {
    const href = props.href ?? "";
    const external = /^https?:\/\//.test(href);
    return external ? <a {...props} target="_blank" rel="noreferrer" /> : <a {...props} />;
  },
};
