"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  diagramHint,
  diagramLede,
  diagramTitle,
  reviewLoop,
  steps,
} from "@/data/ai-investment-research-team";
import type { ResearchLoop, ResearchStep, StepIcon } from "@/data/ai-investment-research-team";
import styles from "./investment-research-team.module.css";

// Interactive 4-step workflow for the "Building My AI Investment Research Team" case study, drawn in the
// same hand-drawn sketchbook style as "My Multi-AI Agent Setup" (multi-agent-setup.tsx). Clicking a step
// (or the review loop) opens its detail card. variant="card" renders a compact, non-interactive version
// for a project card or cover thumbnail.

type Detail = ResearchStep | ResearchLoop;

const focusableSelector = "a[href], button:not([disabled])";

// Hand-drawn step icons, in the pen style of Designer's static cover draft.
function StepArt({ icon }: { icon: StepIcon }) {
  const common = {
    className: styles.artSvg,
    viewBox: "0 0 120 120",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 3.2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (icon) {
    case "thesis": // spiral notebook with a highlighted first line
      return (
        <svg {...common}>
          <path d="M30 8 C52 6, 84 6, 100 8 L101 110 C82 112, 50 113, 29 110 Z" fill="#fffdf8" />
          <path d="M42 7 L41 111" />
          {[22, 40, 58, 76, 94].map((y) => (
            <g key={y}>
              <path d={"M22 " + (y + 4) + " C27 " + (y - 4) + ", 38 " + (y - 4) + ", 41 " + (y + 3)} />
              <circle cx="31" cy={y + 3} r="2.2" fill="currentColor" stroke="none" />
            </g>
          ))}
          <path d="M52 30 L92 29" stroke="#cfe3fb" strokeWidth="11" />
          <path d="M52 50 L88 49 M52 64 L94 63 M52 78 L84 77 M52 92 L91 91" stroke="#7fa3dc" strokeWidth="2.6" />
        </svg>
      );
    case "database": // table with a header row
      return (
        <svg {...common}>
          <path d="M12 14 C40 12, 82 12, 108 14 L109 106 C82 108, 40 109, 11 106 Z" fill="#fffdf8" />
          <path d="M12 36 L109 35 L108 14 C82 12, 40 12, 12 14 Z" fill="#cfe3fb" stroke="none" />
          <path d="M12 36 L109 35" />
          <path d="M44 13 L44 107 M77 13 L77 107" stroke="#7fa3dc" strokeWidth="2.4" />
          <path d="M12 60 L109 59 M12 84 L109 83" stroke="#7fa3dc" strokeWidth="2.4" />
          {[48, 72, 95].map((y) =>
            [20, 52, 85].map((x) => <path key={x + "-" + y} d={"M" + x + " " + y + " L" + (x + 16) + " " + (y - 0.5)} stroke="#7fa3dc" strokeWidth="3" />),
          )}
        </svg>
      );
    case "scan": // page under a magnifying glass
      return (
        <svg {...common}>
          <path d="M16 10 C40 8, 72 8, 92 10 L93 108 C70 110, 40 110, 15 108 Z" fill="#fffdf8" />
          <path d="M28 26 L66 25" strokeWidth="5" />
          <path d="M28 40 L80 39 M28 50 L78 49" stroke="#7fa3dc" strokeWidth="2.6" />
          <rect x="28" y="60" width="26" height="24" rx="2" fill="#cfe3fb" />
          <path d="M28 94 L66 93" stroke="#7fa3dc" strokeWidth="2.6" />
          <circle cx="82" cy="80" r="20" fill="#fbf5e4" fillOpacity="0.85" strokeWidth="3.6" />
          <path d="M96 95 L112 111" strokeWidth="6" />
        </svg>
      );
    case "log": // document with a folded corner and a check badge
      return (
        <svg {...common}>
          <path d="M22 8 L72 7 L94 29 L95 110 C72 112, 44 112, 21 110 Z" fill="#fffdf8" />
          <path d="M72 7 L72 29 L94 29" />
          <path d="M34 44 L82 43 M34 57 L86 56 M34 70 L80 69 M34 83 L84 82" stroke="#7fa3dc" strokeWidth="2.6" />
          <circle cx="84" cy="92" r="19" fill="#cfe3fb" strokeWidth="3" />
          <path d="M75 92 L82 99 L94 85" strokeWidth="3.8" />
        </svg>
      );
  }
}

function Arrow({ vertical = false }: { vertical?: boolean }) {
  return (
    <svg className={vertical ? styles.arrowDown : styles.arrowRight} viewBox="0 0 40 16" aria-hidden="true" focusable="false">
      <path d="M2 9 C12 7, 24 7, 34 8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M28 2.5 L35 8 L28 13.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function InvestmentResearchTeam({ variant = "full" }: { variant?: "full" | "card" }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const isCard = variant === "card";
  const all: Detail[] = [...steps, reviewLoop];
  const open = all.find((d) => d.id === openId) ?? null;
  const titleId = uid + "-title";
  const cardTitleId = uid + "-card-title";

  const close = () => setOpenId(null);

  // Scroll cue: when the detail card has more content below, fade its bottom edge. Hidden once scrolled to the end.
  const [moreBelow, setMoreBelow] = useState(false);
  const updateScrollCue = useCallback(() => {
    const el = cardRef.current;
    if (!el) return;
    setMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 4);
  }, []);
  useEffect(() => {
    if (!openId) return;
    const el = cardRef.current;
    if (!el) return;
    el.scrollTop = 0;
    const frame = requestAnimationFrame(updateScrollCue);
    const observer = new ResizeObserver(updateScrollCue);
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [openId, updateScrollCue]);

  // Dialog behaviour, same as the agent chart: focus in, Escape, focus trap, scroll lock, restore focus.
  useEffect(() => {
    if (!openId) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenId(null);
      } else if (event.key === "Tab") {
        const focusable = cardRef.current?.querySelectorAll<HTMLElement>(focusableSelector);
        if (!focusable?.length) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        } else if (!cardRef.current?.contains(document.activeElement)) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const trigger = triggerRef.current;
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      trigger?.focus();
    };
  }, [openId]);

  const openFrom = (event: React.MouseEvent<HTMLButtonElement>, id: string) => {
    triggerRef.current = event.currentTarget;
    setOpenId(id);
  };

  const renderStep = (s: ResearchStep, index: number) => (
    <li key={s.id} className={styles.stepItem}>
      {index > 0 ? <Arrow /> : null}
      {index > 0 ? <Arrow vertical /> : null}
      <button
        type="button"
        className={styles.node}
        data-step={s.id}
        aria-haspopup={isCard ? undefined : "dialog"}
        aria-expanded={isCard ? undefined : openId === s.id}
        tabIndex={isCard ? -1 : undefined}
        onClick={(event) => openFrom(event, s.id)}
      >
        <span className={styles.art}>
          <StepArt icon={s.icon} />
          <span className={styles.badge} aria-hidden="true">{s.step}</span>
        </span>
        <span className={styles.label}>
          <span className="sr-only">{"Step " + s.step + ": "}</span>
          {isCard && s.cardLabel ? s.cardLabel : s.label}
        </span>
        {!isCard ? (
          <span className={styles.tip} aria-hidden="true">
            {s.oneLiner}
            <span className={styles.tipMore}>Click for more</span>
          </span>
        ) : null}
      </button>
    </li>
  );

  const sheet = (
    <div className={styles.sheetWrap}>
      <span className={styles.tape} aria-hidden="true" />
      <div className={styles.sheet} inert={open ? true : undefined}>
        <header className={styles.sheetHeader}>
          {isCard ? (
            <p className={styles.sheetTitle}>{diagramTitle}</p>
          ) : (
            <h2 id={titleId} className={styles.sheetTitle}>{diagramTitle}</h2>
          )}
          {!isCard ? <p className={styles.sheetLede}>{diagramLede}</p> : null}
          {!isCard ? <p className={styles.hint}>{diagramHint}</p> : null}
        </header>

        <ol className={styles.steps} aria-label="The four steps of my AI investment research workflow">
          {steps.map(renderStep)}
        </ol>

        {/* Feedback loop: Research Log back to the thesis page through the weekday review and Sunday sweep. */}
        <div className={styles.loop}>
          <svg className={styles.loopSvg} viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <defs>
              <marker id={uid + "-loop-arrow"} viewBox="0 0 12 12" refX="6" refY="6" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M2 2 L9 6 L2 10" fill="none" stroke="#1d5fd1" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </marker>
            </defs>
            <path
              className={styles.loopPath}
              d="M875 0 L875 70 C875 92, 862 100, 840 100 L160 100 C138 100, 125 92, 125 70 L125 8"
              markerEnd={"url(#" + uid + "-loop-arrow)"}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span className={styles.loopMobile} aria-hidden="true" />
          <button
            type="button"
            className={styles.loopButton}
            data-step={reviewLoop.id}
            aria-haspopup={isCard ? undefined : "dialog"}
            aria-expanded={isCard ? undefined : openId === reviewLoop.id}
            tabIndex={isCard ? -1 : undefined}
            onClick={(event) => openFrom(event, reviewLoop.id)}
          >
            {isCard ? (
              <span className={styles.loopChip}>Weekday review + Sunday sweep</span>
            ) : (
              <>
                <span className={styles.loopChip}>Weekday review</span>
                {/* Dashed bridge so the return line reads as one continuous loop between the two pills. */}
                <span className={styles.loopBridge} aria-hidden="true" />
                <span className={styles.loopChip}>Sunday sweep</span>
              </>
            )}
            <span className={styles.loopNote} aria-hidden="true">Loops back to step 1, the thesis page</span>
            <span className="sr-only">{": " + reviewLoop.label + ". Loops from the Research Log back to the thesis page."}</span>
          </button>
        </div>
      </div>
    </div>
  );

  if (isCard) {
    return (
      <div className={styles.section + " " + styles.cardVariant} aria-hidden="true">
        {sheet}
      </div>
    );
  }

  return (
    <section className={"portfolio-section " + styles.section} id="ai-investment-research-team" aria-labelledby={titleId}>
      {sheet}

      {open ? (
        <div
          className={styles.overlay}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div className={styles.dialog} data-more-below={moreBelow ? "" : undefined}>
          <div ref={cardRef} className={styles.card} role="dialog" aria-modal="true" aria-labelledby={cardTitleId} data-detail={open.id} onScroll={updateScrollCue}>
            <button ref={closeRef} type="button" className={styles.close} aria-label={"Close " + open.label + " details"} onClick={close}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            <h3 id={cardTitleId}>{open.title}</h3>
            <p className={styles.oneLiner}>{open.oneLiner}</p>

            <h4 className={styles.cardHeading}>What happens</h4>
            <ul>
              {open.details.map((d) => <li key={d}>{d}</li>)}
            </ul>

            <h4 className={styles.cardHeading}>Who and what is involved</h4>
            <ul>
              {open.involves.map((d) => <li key={d}>{d}</li>)}
            </ul>

            {open.examples.length > 0 ? (
              <>
                <h4 className={styles.cardHeading}>Examples</h4>
                <ul>
                  {open.examples.map((d) => <li key={d}>{d}</li>)}
                </ul>
              </>
            ) : null}
          </div>
          <span className={styles.scrollCue} aria-hidden="true" />
          </div>
        </div>
      ) : null}
    </section>
  );
}
