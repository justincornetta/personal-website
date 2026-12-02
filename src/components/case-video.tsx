"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

type CaseVideoProps = {
  src: string;
  poster?: string;
  /** A 4:5 version for phones (max-width: 720px). Needs `posterMobile` too. */
  srcMobile?: string;
  posterMobile?: string;
  caption?: string;
  label?: string;
  autoPlay?: boolean;
  loop?: boolean;
  muted?: boolean;
  controls?: boolean;
  className?: string;
};

const PHONE_QUERY = "(max-width: 720px)";

function subscribePhone(onChange: () => void) {
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/**
 * A muted, looping video for case-study covers and bodies.
 * Autoplay only starts when the visitor hasn't asked for reduced motion,
 * and a pause button is always available for looping clips.
 *
 * With `srcMobile`, phones get their own 4:5 video and poster. Only one video element is ever mounted
 * (chosen on the client), so the other file is never fetched. Until then a <picture> shows the poster
 * that matches the viewport, in a frame whose aspect ratio is already right (no layout shift).
 */
export function CaseVideo({
  src,
  poster,
  srcMobile,
  posterMobile,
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
  const responsive = Boolean(srcMobile && posterMobile);
  // null on the server and during hydration, then true or false on the client.
  const phone = useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => null,
  );
  const useMobile = responsive && phone === true;
  const mounted = !responsive || phone !== null;
  const activeSrc = useMobile ? srcMobile! : src;
  const activePoster = useMobile ? posterMobile : poster;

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
  }, [autoPlay, activeSrc, mounted]);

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
  const frameClass = `case-video__frame${responsive ? " case-video__frame--responsive" : ""}`;

  return (
    <figure className={`case-video ${className}`.trim()}>
      <div className={frameClass}>
        {responsive ? (
          <picture className="case-video__still">
            <source media={PHONE_QUERY} srcSet={posterMobile} />
            <img src={poster} alt="" width={1600} height={900} />
          </picture>
        ) : null}
        {mounted ? (
          <video
            key={activeSrc}
            ref={ref}
            src={activeSrc}
            poster={activePoster}
            muted={muted}
            loop={loop}
            playsInline
            controls={controls}
            preload="metadata"
            aria-label={label ?? caption}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
          />
        ) : null}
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
