import { MultiAgentSetup } from "./multi-agent-setup";

/** The live agent chart from the Projects page, in a scrollable 16:9 box for case-study bodies. */
export function AgentMapEmbed({ caption }: { caption?: string }) {
  return (
    <figure className="agent-map not-prose">
      <div
        className="case__cover case__cover--chart agent-map__frame"
        tabIndex={0}
        role="region"
        aria-label="My Multi-AI Agent Setup chart. Scroll inside to see all of it."
      >
        <MultiAgentSetup />
      </div>
      {caption ? <figcaption className="case-video__caption">{caption}</figcaption> : null}
    </figure>
  );
}
