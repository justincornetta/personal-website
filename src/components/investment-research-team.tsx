"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  diagramHint,
  diagramLede,
  diagramTitle,
  leadArrowLabel,
  leadBot,
  loopLabels,
  reviewLoop,
  scanBots,
  steps,
} from "@/data/ai-investment-research-team";
import type { DetailCopy, ResearchBot, ResearchStep, StepIcon } from "@/data/ai-investment-research-team";
import styles from "./investment-research-team.module.css";

// Interactive workflow for the "Building My AI Investment Research Team" case study (Designer's approved
// "Option B" layout), drawn in the same hand-drawn sketchbook style as "My Multi-AI Agent Setup"
// (multi-agent-setup.tsx). JMJ Capital sits above step 3, the three scan bots sit inside the step 3 box,
// and the review loop runs along the bottom. Clicking a bot, a step, or the loop opens its detail card.
// variant="card" renders a compact, non-interactive version for a project card or cover thumbnail.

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

// Painted bot avatar in the same sketched circle as "My Multi-AI Agent Setup" (PhotoArt there).
function BotAvatar({ bot, uid }: { bot: ResearchBot; uid: string }) {
  const clip = uid + "-clip-" + bot.id;
  return (
    <svg className={styles.artSvg} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={clip}>
          <circle cx="50" cy="50" r="46" />
        </clipPath>
      </defs>
      <g clipPath={"url(#" + clip + ")"}>
        <image href={bot.avatar} x="4" y="4" width="92" height="92" preserveAspectRatio="xMidYMid slice" />
      </g>
      <circle className={styles.ink} cx="50" cy="50" r="47.2" strokeWidth="2.3" />
      <circle className={styles.ink} cx="50" cy="50" r="46.2" strokeWidth="1" opacity="0.55" />
    </svg>
  );
}

function Arrow({ vertical = false }: { vertical?: boolean }) {
  return (
    <svg className={vertical ? styles.arrowDown : styles.arrowRight} viewBox="0 0 40 16" aria-hidden="true" focusable="false">
      <path d="M2 9 C12 7, 24 7, 34 8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M28 2.5 L35 8 L28 13.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Dashed connectors, drawn from the measured positions of the boxes they link so they line up at any width.
type Lines = { w: number; h: number; paths: { d: string; arrow?: boolean }[] };

function useConnectorLines(ref: React.RefObject<HTMLDivElement | null>, measure: (board: HTMLElement) => Lines, deps: unknown) {
  const [lines, setLines] = useState<Lines>({ w: 0, h: 0, paths: [] });
  useLayoutEffect(() => {
    const board = ref.current;
    if (!board) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setLines(measure(board)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(board);
    document.fonts?.ready.then(update);
    window.addEventListener("load", update);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("load", update);
    };
  }, [ref, measure, deps]);
  return lines;
}

const f = (n: number) => n.toFixed(1);

// Desktop: JMJ Capital's arrow down into the step 3 box, and the bottom return loop.
function measureDesktop(board: HTMLElement): Lines {
  if (window.matchMedia("(max-width: 719px)").matches && !board.closest("[data-card-mode]")) return { w: 0, h: 0, paths: [] };
  const o = board.getBoundingClientRect();
  const box = (sel: string) => {
    const el = board.querySelector<HTMLElement>(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (!r.width) return null;
    return { l: r.left - o.left, r: r.right - o.left, t: r.top - o.top, b: r.bottom - o.top, cx: r.left - o.left + r.width / 2, cy: r.top - o.top + r.height / 2 };
  };
  const paths: Lines["paths"] = [];
  const card = Boolean(board.closest("[data-card-mode]"));
  const scanBox = box("[data-scan-box]");
  const lead = box("[data-lead-avatar]");
  const step1Label = box('[data-step="thesis"] [data-label]');
  const step3Label = box('[data-step="daily-scan"]');
  const step4Label = box('[data-step="research-log"] [data-label]');
  const loopBtn = box("[data-loop-button]");
  const loop = box("[data-loop]");
  const weekday = box("[data-loop-chip='weekday']");
  const center = box("[data-loop-chip='center']");
  const sunday = box("[data-loop-chip='sunday']");

  // JMJ Capital down into the top of the step 3 box.
  const leadEnd = lead && (card ? lead : box("[data-lead-sub]"));
  if (leadEnd && scanBox) {
    paths.push({ d: "M" + f(scanBox.cx) + " " + f(leadEnd.b + 4) + " L" + f(scanBox.cx) + " " + f(scanBox.t - 7), arrow: true });
  }

  const cardChip = card ? box("[data-loop-button] > span") : null;
  if (loop && loopBtn && cardChip && step4Label && step1Label) {
    const y = cardChip.cy;
    const radius = 8;
    paths.push({ d: "M" + f(step4Label.cx) + " " + f(step4Label.b + 4) + " L" + f(step4Label.cx) + " " + f(y - radius) + " Q" + f(step4Label.cx) + " " + f(y) + " " + f(step4Label.cx - radius) + " " + f(y) + " L" + f(cardChip.r + 6) + " " + f(y) });
    paths.push({ d: "M" + f(cardChip.l - 6) + " " + f(y) + " L" + f(step1Label.cx + radius) + " " + f(y) + " Q" + f(step1Label.cx) + " " + f(y) + " " + f(step1Label.cx) + " " + f(y - radius) + " L" + f(step1Label.cx) + " " + f(step1Label.b + 6), arrow: true });
  } else if (loop && loopBtn) {
    const y = loopBtn.cy;
    const radius = 14;
    // Step 4 label down, round the corner, along the bottom to the Sunday sweep pill.
    if (step4Label && sunday) {
      paths.push({ d: "M" + f(step4Label.cx) + " " + f(step4Label.b + 6) + " L" + f(step4Label.cx) + " " + f(y - radius) + " Q" + f(step4Label.cx) + " " + f(y) + " " + f(step4Label.cx - radius) + " " + f(y) + " L" + f(sunday.r + 12) + " " + f(y) });
    }
    // Bridges between the pills, with a gap on each side, so the bottom line reads as one loop.
    if (weekday && center) paths.push({ d: "M" + f(weekday.r + 12) + " " + f(y) + " L" + f(center.l - 12) + " " + f(y) });
    if (center && sunday) paths.push({ d: "M" + f(center.r + 12) + " " + f(y) + " L" + f(sunday.l - 12) + " " + f(y) });
    // Daily scan pill down into the centre pill.
    if (step3Label && center && !card) {
      paths.push({ d: "M" + f(step3Label.cx) + " " + f(step3Label.b + 4) + " L" + f(step3Label.cx) + " " + f(center.t - 3) });
    }
    // Bottom line up into the step 1 label.
    if (step1Label && weekday) {
      paths.push({ d: "M" + f(weekday.l - 12) + " " + f(y) + " L" + f(step1Label.cx + radius) + " " + f(y) + " Q" + f(step1Label.cx) + " " + f(y) + " " + f(step1Label.cx) + " " + f(y - radius) + " L" + f(step1Label.cx) + " " + f(step1Label.b + 9), arrow: true });
    }
  }
  return { w: o.width, h: o.height, paths };
}

export function InvestmentResearchTeam({ variant = "full" }: { variant?: "full" | "card" }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const isCard = variant === "card";
  const all: DetailCopy[] = [...steps, leadBot, ...scanBots, reviewLoop];
  const open = all.find((d) => d.id === openId) ?? null;
  const titleId = uid + "-title";
  const cardTitleId = uid + "-card-title";
  const lines = useConnectorLines(boardRef, measureDesktop, isCard);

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

  const buttonProps = (id: string) => ({
    "data-step": id,
    "aria-haspopup": isCard ? undefined : ("dialog" as const),
    "aria-expanded": isCard ? undefined : openId === id,
    tabIndex: isCard ? -1 : undefined,
  });

  const tip = (text: string) =>
    !isCard ? (
      <span className={styles.tip} aria-hidden="true">
        {text}
        <span className={styles.tipMore}>Click for more</span>
      </span>
    ) : null;

  const renderStep = (s: ResearchStep) => (
    <li key={s.id} className={styles.stepItem + " " + (styles["s" + s.step] ?? "")}>
      {s.step > 1 ? <Arrow /> : null}
      {s.step > 1 ? <Arrow vertical /> : null}
      {s.step === 3 ? (
        <div className={styles.scanGroup}>
          <div className={styles.scanBox} data-scan-box="" role="group" aria-label="Step 3: Daily scan, run by three scan bots">
            <span className={styles.badge + " " + styles.boxBadge} aria-hidden="true">3</span>
            <ul className={styles.bots}>
              {scanBots.map((bot) => (
                <li key={bot.id}>
                  <button type="button" className={styles.bot} onClick={(event) => openFrom(event, bot.id)} {...buttonProps(bot.id)}>
                    <span className={styles.botAvatar}>
                      <BotAvatar bot={bot} uid={uid + (isCard ? "-c" : "")} />
                    </span>
                    <span className={styles.botName}>{bot.label}</span>
                    <span className={styles.botTickers}>{bot.tickers}</span>
                    {tip(bot.oneLiner)}
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className={styles.scanLabel} onClick={(event) => openFrom(event, s.id)} {...buttonProps(s.id)}>
              <span className="sr-only">Step 3: </span>
              {s.label}
              {tip(s.oneLiner)}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={styles.node} onClick={(event) => openFrom(event, s.id)} {...buttonProps(s.id)}>
          <span className={styles.art}>
            <StepArt icon={s.icon ?? "thesis"} />
            <span className={styles.badge} aria-hidden="true">{s.step}</span>
          </span>
          <span className={styles.label} data-label="">
            <span className="sr-only">{"Step " + s.step + ": "}</span>
            {isCard && s.cardLabel ? s.cardLabel : s.label}
          </span>
          {tip(s.oneLiner)}
        </button>
      )}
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

        <div className={styles.board} ref={boardRef}>
          <svg className={styles.lines} width={lines.w} height={lines.h} viewBox={"0 0 " + lines.w + " " + lines.h} aria-hidden="true" focusable="false">
            <defs>
              <marker id={uid + "-line-arrow" + (isCard ? "-c" : "")} viewBox="0 0 12 12" refX="9" refY="6" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M2 2 L9 6 L2 10" fill="none" stroke="#1d5fd1" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </marker>
              <marker id={uid + "-lead-arrow" + (isCard ? "-c" : "")} viewBox="0 0 12 12" refX="9" refY="6" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M2 2 L9 6 L2 10" fill="none" stroke="#2a3fb5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </marker>
            </defs>
            {lines.paths.map((p, i) => (
              <path
                key={i}
                d={p.d}
                className={i === 0 ? styles.leadLine : styles.loopPath}
                markerEnd={p.arrow ? "url(#" + uid + (i === 0 ? "-lead-arrow" : "-line-arrow") + (isCard ? "-c" : "") + ")" : undefined}
              />
            ))}
          </svg>

          {/* JMJ Capital, centred above step 3. */}
          <div className={styles.leadSlot}>
            <button type="button" className={styles.lead} onClick={(event) => openFrom(event, leadBot.id)} {...buttonProps(leadBot.id)}>
              <span className={styles.leadAvatar} data-lead-avatar="">
                <BotAvatar bot={leadBot} uid={uid + "-lead" + (isCard ? "-c" : "")} />
              </span>
              <span className={styles.label}>{leadBot.label}</span>
              {!isCard ? <span className={styles.leadSub} data-lead-sub="">{leadBot.subLabel}</span> : null}
              {tip(leadBot.oneLiner)}
            </button>
            {!isCard ? <span className={styles.leadArrowLabel}>{leadArrowLabel}</span> : null}
            <span className={styles.leadMobileArrow} aria-hidden="true" />
          </div>

          <ol className={styles.steps} aria-label="The four steps of my AI investment research workflow">
            {steps.map(renderStep)}
          </ol>

          {/* Feedback loop: Research Log and Daily scan down to the review pills, then back to the thesis page. */}
          <div className={styles.loop} data-loop="">
            <span className={styles.loopMobile} aria-hidden="true" />
            <button type="button" className={styles.loopButton} data-loop-button="" onClick={(event) => openFrom(event, reviewLoop.id)} {...buttonProps(reviewLoop.id)}>
              {isCard ? (
                <span className={styles.loopChip}>{loopLabels.card}</span>
              ) : (
                <>
                  <span className={styles.loopChip} data-loop-chip="weekday">{loopLabels.weekday}</span>
                  <span className={styles.loopBridge} aria-hidden="true" />
                  <span className={styles.loopChip} data-loop-chip="center">{loopLabels.center}</span>
                  <span className={styles.loopBridge} aria-hidden="true" />
                  <span className={styles.loopChip} data-loop-chip="sunday">{loopLabels.sunday}</span>
                </>
              )}
              <span className={styles.loopNote} aria-hidden="true">Loops back to step 1, the thesis page</span>
              <span className="sr-only">{": " + reviewLoop.label + ". Loops from the Research Log and the daily scan back to the thesis page."}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (isCard) {
    return (
      <div className={styles.section + " " + styles.cardVariant} data-card-mode="" aria-hidden="true">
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
