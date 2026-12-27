import type { AnchorHTMLAttributes } from "react";
import { CaseVideo } from "./case-video";
import { GalleryCarousel } from "./gallery-carousel";
import type { GalleryItem } from "@/lib/content";

/**
 * Case-study and About bodies are plain Markdown (headings, lists, links),
 * styled by the `.prose-content` rules in globals.css. Bodies can also include
 * a screenshot carousel, a single <Screenshot>, and a looping <Video> that starts muted. External links open in a new tab.
 */
export const mdxComponents = {
  ScreenshotCarousel: ({ items, title, subtitle }: { items: string; title: string; subtitle?: string }) => (
    <GalleryCarousel inline items={JSON.parse(items) as GalleryItem[]} title={title} subtitle={subtitle} />
  ),
  // One screenshot that opens full size when tapped. `srcMobile` is a tighter version, so the text stays readable on phones. Give its size if the shape differs, so the page doesn't jump.
  Screenshot: ({ src, srcMobile, widthMobile, heightMobile, alt, width, height, caption }: { src: string; srcMobile?: string; widthMobile?: string; heightMobile?: string; alt: string; width: string; height: string; caption?: string }) => (
    <figure className="case-shot">
      <a href={src} target="_blank" rel="noreferrer">
        <picture>
          {srcMobile ? <source media="(max-width: 720px)" srcSet={srcMobile} width={widthMobile} height={heightMobile} /> : null}
          <img src={src} alt={alt} width={Number(width)} height={Number(height)} loading="lazy" />
        </picture>
      </a>
      {caption ? <figcaption className="case-video__caption">{caption}</figcaption> : null}
    </figure>
  ),
  // A looping clip that starts muted, with pause and sound buttons. It stays paused for visitors who prefer reduced motion.
  Video: ({ src, poster, caption }: { src: string; poster?: string; caption?: string }) => (
    <CaseVideo className="case-video--inline" src={src} poster={poster} caption={caption} />
  ),
  a: (props: AnchorHTMLAttributes<HTMLAnchorElement>) => {
    const href = props.href ?? "";
    const external = /^https?:\/\//.test(href);
    return external ? <a {...props} target="_blank" rel="noreferrer" /> : <a {...props} />;
  },
};
