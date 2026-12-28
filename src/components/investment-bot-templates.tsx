"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import styles from "./investment-research-team.module.css";

type CopyState = "copied" | "error" | "manual" | null;

// Public Grok Bot template for each bot, opened in a new tab from its detail panel.
const GROK_BOT_TEMPLATES: Record<string, string> = {
  "jmj-capital": "https://x.ai/bot/AZpEHrZ6DPr9Qqti9jBdQ",
  "eos-mafia": "https://x.ai/bot/gi5Jar0ELi6hA42Y6cSsh",
  "neoclouds": "https://x.ai/bot/4qcBWKvzEPlqD_H2fMozx",
  "neuronetics": "https://x.ai/bot/e_Ngb9EvoijJU8L6njhZ9",
  "noah": "https://x.ai/bot/GwxXa_RCIuWTlKE8sa2wS",
};

function legacyCopy(text: string, container: HTMLElement | null): boolean {
  if (!container) return false;
  const previous = document.activeElement as HTMLElement | null;
  const area = document.createElement("textarea");
  area.value = text;
  area.readOnly = true;
  area.setAttribute("aria-hidden", "true");
  area.tabIndex = -1;
  area.className = styles.copyBuffer;
  container.appendChild(area);
  try {
    area.focus({ preventScroll: true });
    area.select();
    area.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    area.remove();
    previous?.focus({ preventScroll: true });
  }
}

export function InvestmentBotTemplates({ slug, botName, inert = false }: { slug: string; botName?: string; inert?: boolean }) {
  const overall = slug === "overall-system-setup";
  const grokBotUrl = overall ? undefined : GROK_BOT_TEMPLATES[slug];
  const name = overall ? "Overall System Setup" : "Bot prompt";
  const accessibleName = overall ? "Overall System Setup" : botName + " bot prompt";
  const download = overall ? "overall-system-setup.md" : slug + "-bot-prompt.md";
  const path = "/templates/ai-investment-research-team/" + slug + ".md";
  const headingId = useId();

  const [state, setState] = useState<CopyState>(null);
  const [manual, setManual] = useState<string | null>(null);
  const rootRef = useRef<HTMLElement>(null);
  const cache = useRef<Promise<string> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busy = useRef(false);
  const mounted = useRef(true);

  const load = useCallback((): Promise<string> => {
    if (cache.current) return cache.current;
    const request = fetch(path).then((response) => {
      if (!response.ok) throw new Error("Template unavailable");
      return response.text();
    });
    cache.current = request;
    request.catch(() => { cache.current = null; });
    return request;
  }, [path]);

  useEffect(() => {
    mounted.current = true;
    // Load the file ahead of time so a click can copy without waiting on the network.
    load().catch(() => {});
    return () => {
      mounted.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [load]);

  const copy = async () => {
    if (busy.current) return;
    busy.current = true;
    if (timer.current) clearTimeout(timer.current);
    setManual(null);
    try {
      const text = await load();
      if (!mounted.current) return;
      let copied = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          copied = true;
        }
      } catch {
        // Fall back to the selection-based copy below.
      }
      if (!mounted.current) return;
      if (!copied) copied = legacyCopy(text, rootRef.current);
      if (copied) {
        setState("copied");
        timer.current = setTimeout(() => setState(null), 2000);
      } else {
        setState("manual");
        setManual(text);
      }
    } catch {
      if (mounted.current) setState("error");
    } finally {
      busy.current = false;
    }
  };

  const copied = state === "copied";
  const message = !state ? "" :
    state === "copied" ? name + " copied to clipboard." :
    state === "manual" ? "Could not copy automatically. Select and copy the text below, or download the file." :
    "Could not load the " + (overall ? "Overall System Setup" : "bot prompt") + ". Try again or download the file.";

  const actions = (
    <div className={styles.templateActions}>
      <button
        type="button"
        className={styles.templateButton + " " + styles.copyButton}
        data-copied={copied ? "" : undefined}
        aria-label={"Copy " + accessibleName}
        onClick={copy}
      >
        <span className={styles.copyLabels} aria-hidden="true">
          <span className={copied ? styles.hiddenLabel : undefined}>Copy</span>
          <span className={copied ? undefined : styles.hiddenLabel}>Copied</span>
        </span>
      </button>
      <a
        className={styles.templateButton}
        href={path}
        download={download}
        aria-label={"Download " + accessibleName + " (.md)"}
      >
        Download (.md)
      </a>
      {grokBotUrl ? (
        <a
          className={styles.templateButton + " " + styles.useInGrokButton}
          href={grokBotUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={"Use " + botName + " in Grok Bot (opens in a new tab)"}
        >
          Use in Grok Bot
          <svg className={styles.externalIcon} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <path d="M6.5 3.5H3.5v9h9v-3" />
            <path d="M9.5 2.5h4v4" />
            <path d="M13.5 2.5 7.5 8.5" />
          </svg>
        </a>
      ) : null}
    </div>
  );

  const manualArea = manual !== null ? (
    <textarea
      className={styles.manualCopy}
      aria-label={accessibleName + " text"}
      readOnly
      value={manual}
      onFocus={(event) => event.currentTarget.select()}
    />
  ) : null;

  const feedback = (
    <p className={state && state !== "copied" ? styles.copyError : "sr-only"} role="status" aria-live="polite" aria-atomic="true">
      {message}
    </p>
  );

  if (overall) {
    return (
      <section ref={rootRef} className={styles.overallSetup} aria-labelledby={headingId} data-template="overall" inert={inert || undefined}>
        <div className={styles.templateInfo}>
          <h3 id={headingId} className={styles.overallTitle}>Overall System Setup</h3>
          <p className={styles.overallDescription}>Build the full system, then open any bot above for its prompt.</p>
        </div>
        <div className={styles.setupGuide}>
          <h4 className={styles.setupGuideTitle}>How to set this up for yourself</h4>
          <ol className={styles.setupSteps}>
            <li>
              <strong>Build the shared workspace:</strong> Copy or download the Overall System Setup prompt below and paste it into your AI assistant to draft your thesis pages and Notion databases.
            </li>
            <li>
              <strong>Add your bots:</strong> Click any bot in the diagram above to <strong>Use in Grok Bot</strong> (one-click import with built-in onboarding) or <strong>Copy / Download (.md)</strong> to run it in Claude, ChatGPT, Codex, or another tool.
            </li>
            <li>
              <strong>Test before scheduling:</strong> Run one manual scan and verify the output before turning on weekday schedules.
            </li>
          </ol>
        </div>
        {actions}
        {manualArea}
        {feedback}
      </section>
    );
  }

  return (
    <section ref={rootRef} className={styles.templates} aria-label={botName + " template"}>
      <h4 className={styles.cardHeading}>Use this bot</h4>
      <div className={styles.templateRow} data-template="bot">
        <div className={styles.templateInfo}>
          <span className={styles.templateName}>Bot prompt</span>
          <span className={styles.templateDescription}>Setup steps and full instructions.</span>
        </div>
        {actions}
        {manualArea}
      </div>
      {feedback}
    </section>
  );
}
