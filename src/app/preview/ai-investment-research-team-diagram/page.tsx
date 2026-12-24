import type { Metadata } from "next";
import { InvestmentResearchTeam } from "@/components/investment-research-team";
import styles from "./preview.module.css";

// Review-only page for the interactive workflow diagram of the "Building My AI Investment Research Team"
// case study. It is not linked from anywhere on the site and is kept out of search results, so Justin and
// Designer can click through the diagram on a deploy preview before the case study itself is published.

export const metadata: Metadata = {
  title: "Preview: AI investment research team diagram",
  robots: { index: false, follow: false },
};

export default function InvestmentResearchTeamDiagramPreview() {
  return (
    <div className="portfolio-page">
      <div className="section__inner">
        <header className="portfolio-page__header">
          <h1>Preview: AI investment research team diagram</h1>
          <p className={styles.note}>
            Review copy for the case study diagram. This page is not linked from the site and is hidden from search engines.
          </p>
        </header>

        <InvestmentResearchTeam />

        <section className={styles.cardPreview} aria-labelledby="card-mode-title">
          <h2 id="card-mode-title">Card mode (compact, not interactive)</h2>
          <p className={styles.note}>How the same diagram looks shrunk to about the width of a project card.</p>
          <div className={styles.cardFrame}>
            <InvestmentResearchTeam variant="card" />
          </div>
        </section>
      </div>
    </div>
  );
}
