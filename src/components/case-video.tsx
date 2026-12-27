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
  controls?: boolean;
  className?: string;
};

/** Sent when one video turns its sound on, so the others go quiet. */
const SOUND_EVENT = "case-video:sound";

/** How far the skip buttons jump, in seconds. */
const SKIP = 5;

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

const PHONE_QUERY = "(max-width: 720px)";

function subscribePhone(onChange: () => void) {
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/**
 * A looping video for case-study covers and bodies. It always starts muted. Visitors can turn the sound on,
 * and only one video plays sound at a time.
 * Autoplay only starts when the visitor hasn't asked for reduced motion, and only while the video is on screen,
 * and looping clips always have a pause button and a progress bar to move back and forth in.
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
  controls = false,
  className = "",
}: CaseVideoProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const barRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  /** Whether the video should play when it's on screen. The visitor's last press of play or pause decides. */
  const wantsPlay = useRef<boolean | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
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

  // Play only while the video is on screen, so a page with several clips doesn't download and run them all at once.
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    const sync = () => {
      if (visible && wantsPlay.current) {
        video.play().catch(() => setPlaying(false));
      } else {
        video.pause();
      }
    };
    const onMotion = () => {
      wantsPlay.current = autoPlay && !reduce.matches;
      sync();
    };
    // Null means the visitor hasn't pressed play or pause yet.
    wantsPlay.current ??= autoPlay && !reduce.matches;
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        sync();
      },
      { threshold: 0.25 },
    );
    observer.observe(video);
    reduce.addEventListener("change", onMotion);
    return () => {
      observer.disconnect();
      reduce.removeEventListener("change", onMotion);
    };
  }, [autoPlay, activeSrc, mounted]);

  useEffect(() => {
    const onSound = (event: Event) => {
      if ((event as CustomEvent<HTMLVideoElement | null>).detail !== ref.current) setMuted(true);
    };
    window.addEventListener(SOUND_EVENT, onSound);
    return () => window.removeEventListener(SOUND_EVENT, onSound);
  }, []);

  // The bar is written to directly, so a playing video doesn't re-render the component on every frame.
  const showProgress = () => {
    const video = ref.current;
    const bar = barRef.current;
    if (!video || !bar || !video.duration) return;
    const text = `${clock(video.currentTime)} / ${clock(video.duration)}`;
    bar.max = String(video.duration);
    bar.value = String(video.currentTime);
    bar.style.setProperty("--played", `${(video.currentTime / video.duration) * 100}%`);
    if (timeRef.current && timeRef.current.textContent !== text) {
      timeRef.current.textContent = text;
      bar.setAttribute("aria-valuetext", text.replace("/", "of"));
    }
  };

  useEffect(() => {
    showProgress();
    if (!playing) return;
    let frame = requestAnimationFrame(function tick() {
      showProgress();
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, activeSrc]);

  const seek = (seconds: number) => {
    const video = ref.current;
    if (!video || !video.duration) return;
    // Stop just short of the end, where a looping video would jump back to the start.
    video.currentTime = Math.min(Math.max(seconds, 0), video.duration - 0.05);
    showProgress();
  };

  const toggleSound = () => {
    const video = ref.current;
    if (!video) return;
    // Set it on the element inside the click, because browsers only allow sound from a user's tap.
    video.muted = !muted;
    setMuted(!muted);
    if (muted) {
      window.dispatchEvent(new CustomEvent(SOUND_EVENT, { detail: video }));
      wantsPlay.current = true;
      video.play().catch(() => setPlaying(false));
    }
  };

  const toggle = () => {
    const video = ref.current;
    if (!video) return;
    wantsPlay.current = video.paused;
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
            onLoadedMetadata={showProgress}
            onSeeked={showProgress}
            onClick={showToggle ? toggle : undefined}
          />
        ) : null}
      </div>
      {showToggle ? (
        <div className="case-video__seek">
          <button type="button" className="case-video__skip" onClick={() => seek((ref.current?.currentTime ?? 0) - SKIP)} aria-label={`Go back ${SKIP} seconds`}>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4.5 9.5A8.3 8.3 0 1 1 3.8 14M4 4.5v5h5" />
              <text x="12" y="16.2" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="currentColor" stroke="none">{SKIP}</text>
            </svg>
          </button>
          <input
            ref={barRef}
            type="range"
            min={0}
            max={1}
            step="any"
            defaultValue={0}
            aria-label="Video progress"
            onChange={(event) => seek(event.currentTarget.valueAsNumber)}
          />
          <button type="button" className="case-video__skip" onClick={() => seek((ref.current?.currentTime ?? 0) + SKIP)} aria-label={`Skip ahead ${SKIP} seconds`}>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19.5 9.5A8.3 8.3 0 1 0 20.2 14M20 4.5v5h-5" />
              <text x="12" y="16.2" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="currentColor" stroke="none">{SKIP}</text>
            </svg>
          </button>
          <span ref={timeRef} className="case-video__time" />
        </div>
      ) : null}
      {caption || showToggle ? (
        <figcaption className="case-video__bar">
          <span className="case-video__caption">{caption}</span>
          {showToggle ? (
            <span className="case-video__buttons">
              <button
                type="button"
                className="case-video__toggle"
                onClick={toggleSound}
                aria-label={muted ? "Turn sound on" : "Turn sound off"}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
                  <path d={muted ? "M16 9.5l5 5M21 9.5l-5 5" : "M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.5a7.8 7.8 0 0 1 0 11"} />
                </svg>
                <span>{muted ? "Unmute" : "Mute"}</span>
              </button>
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
            </span>
          ) : null}
        </figcaption>
      ) : null}
    </figure>
  );
}
