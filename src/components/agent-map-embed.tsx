"use client";

import { useId, useState } from "react";
import { MultiAgentSetup } from "./multi-agent-setup";

/**
 * The live agent chart for case-study bodies. It opens on the diagram itself (no intro copy) in a clipped
 * preview, with a button to show the rest. There is no inner scroll box, so touch and wheel scrolling
 * always move the page. Keyboard focus inside the clipped part expands it.
 */
export function AgentMapEmbed({ caption }: { caption?: string }) {
  const [expanded, setExpanded] = useState(false);
  const regionId = useId();

  return (
    <figure className="agent-map not-prose">
      <div
        id={regionId}
        className={`agent-map__frame${expanded ? " is-expanded" : ""}`}
        onFocusCapture={() => setExpanded(true)}
      >
        <MultiAgentSetup embedded />
        {expanded ? null : <div className="agent-map__fade" aria-hidden="true" />}
      </div>
      <div className="agent-map__bar">
        {caption ? <figcaption className="case-video__caption">{caption}</figcaption> : <span />}
        <button
          type="button"
          className="case-video__toggle"
          aria-expanded={expanded}
          aria-controls={regionId}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? "Show less" : "Show the full chart"}
        </button>
      </div>
    </figure>
  );
}
