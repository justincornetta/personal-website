"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./investment-research-team.module.css";

const templates = [
  { file: "prompt", name: "Bot prompt", description: "Defines the bot's role and rules.", suffix: "bot-prompt" },
  { file: "setup", name: "Setup prompt", description: "Guides you through setup.", suffix: "setup-prompt" },
] as const;

type TemplateFile = (typeof templates)[number]["file"];
type CopyState = { file: TemplateFile; status: "copied" | "error" | "manual" } | null;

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

export function InvestmentBotTemplates({ slug, botName }: { slug: string; botName: string }) {
  const [state, setState] = useState<CopyState>(null);
  const [manual, setManual] = useState<{ file: TemplateFile; text: string } | null>(null);
  const rootRef = useRef<HTMLElement>(null);
  const cache = useRef<Partial<Record<TemplateFile, Promise<string>>>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busy = useRef(false);
  const mounted = useRef(true);

  const path = (file: TemplateFile) => "/templates/ai-investment-research-team/" + slug + "/" + file + ".md";

  const load = useCallback((file: TemplateFile): Promise<string> => {
    const existing = cache.current[file];
    if (existing) return existing;
    const request = fetch("/templates/ai-investment-research-team/" + slug + "/" + file + ".md").then((response) => {
      if (!response.ok) throw new Error("Template unavailable");
      return response.text();
    });
    cache.current[file] = request;
    request.catch(() => { delete cache.current[file]; });
    return request;
  }, [slug]);

  useEffect(() => {
    mounted.current = true;
    // Load both files when the panel opens so a click can copy without waiting on the network.
    for (const t of templates) load(t.file).catch(() => {});
    return () => {
      mounted.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [load]);

  const copy = async (file: TemplateFile) => {
    if (busy.current) return;
    busy.current = true;
    if (timer.current) clearTimeout(timer.current);
    setManual(null);
    try {
      const text = await load(file);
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
        setState({ file, status: "copied" });
        timer.current = setTimeout(() => setState(null), 2000);
      } else {
        setState({ file, status: "manual" });
        setManual({ file, text });
      }
    } catch {
      if (mounted.current) setState({ file, status: "error" });
    } finally {
      busy.current = false;
    }
  };

  const active = state ? templates.find((t) => t.file === state.file) : null;
  const message = !state || !active ? "" :
    state.status === "copied" ? active.name + " copied to clipboard." :
    state.status === "manual" ? "Could not copy automatically. Select and copy the text below, or download the file." :
    "Could not load the " + active.name.toLowerCase() + ". Try again or download the file.";

  return (
    <section ref={rootRef} className={styles.templates} aria-label={botName + " templates"}>
      <h4 className={styles.cardHeading}>Templates</h4>
      <ul className={styles.templateList}>
        {templates.map((t) => {
          const copied = state?.file === t.file && state.status === "copied";
          return (
            <li key={t.file} className={styles.templateRow} data-template={t.file}>
              <div className={styles.templateInfo}>
                <span className={styles.templateName}>{t.name}</span>
                <span className={styles.templateDescription}>{t.description}</span>
              </div>
              <div className={styles.templateActions}>
                <button
                  type="button"
                  className={styles.templateButton + " " + styles.copyButton}
                  data-copied={copied ? "" : undefined}
                  aria-label={"Copy " + botName + " " + t.name.toLowerCase()}
                  onClick={() => copy(t.file)}
                >
                  <span className={styles.copyLabels} aria-hidden="true">
                    <span className={copied ? styles.hiddenLabel : undefined}>Copy</span>
                    <span className={copied ? undefined : styles.hiddenLabel}>Copied</span>
                  </span>
                </button>
                <a
                  className={styles.templateButton}
                  href={path(t.file)}
                  download={slug + "-" + t.suffix + ".md"}
                  aria-label={"Download " + botName + " " + t.name.toLowerCase() + " (.md)"}
                >
                  Download (.md)
                </a>
              </div>
              {manual?.file === t.file ? (
                <textarea
                  className={styles.manualCopy}
                  aria-label={botName + " " + t.name.toLowerCase() + " text"}
                  readOnly
                  value={manual.text}
                  onFocus={(event) => event.currentTarget.select()}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className={state && state.status !== "copied" ? styles.copyError : "sr-only"} role="status" aria-live="polite" aria-atomic="true">
        {message}
      </p>
    </section>
  );
}
