"use client";

import { useEffect, useRef, useState } from "react";

type CaseVideoProps = {
  src: string;
  poster?: string;
  caption?: string;
  label?: string;
  autoPlay?: boolean;
  loop?: boolean;
  muted?: boolean;
  controls?: boolean;
  className?: string;
};

/**
 * A muted, looping video for case-study covers and bodies.
 * Autoplay only starts when the visitor hasn't asked for reduced motion,
 * and a pause button is always available for looping clips.
 */
export function CaseVideo({
  src,
  poster,
  caption,
  label,
  autoPlay = true,
  loop = true,
  muted = true,
  controls = false,
  className = "",
}: CaseVideoProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video || !autoPlay) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      if (reduce.matches) {
        video.pause();
      } else {
        video.play().catch(() => setPlaying(false));
      }
    };
    sync();
    reduce.addEventListener("change", sync);
    return () => reduce.removeEventListener("change", sync);
  }, [autoPlay]);

  const toggle = () => {
    const video = ref.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => setPlaying(false));
    } else {
      video.pause();
    }
  };

  const showToggle = !controls && loop;

  return (
    <figure className={`case-video ${className}`.trim()}>
      <div className="case-video__frame">
        <video
          ref={ref}
          src={src}
          poster={poster}
          muted={muted}
          loop={loop}
          playsInline
          controls={controls}
          preload="metadata"
          aria-label={label ?? caption}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
      </div>
      {caption || showToggle ? (
        <figcaption className="case-video__bar">
          <span className="case-video__caption">{caption}</span>
          {showToggle ? (
            <button
              type="button"
              className="case-video__toggle"
              onClick={toggle}
              aria-label={playing ? "Pause video" : "Play video"}
            >
              {playing ? (
                <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                  <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
                </svg>
              )}
              <span>{playing ? "Pause" : "Play"}</span>
            </button>
          ) : null}
        </figcaption>
      ) : null}
    </figure>
  );
}
