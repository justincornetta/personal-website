// "Building My AI Investment Research Team": the Option B workflow diagram (4 steps, the 4 investment bots, Noah,
// and the review loop).
//
// Every word shown in the diagram lives in this file, so final copy from JMJ Capital can be dropped in
// with a single-file edit. Source: the personal Notion case study page
// "Building My AI Investment Research Team" (4152386c-248f-818f-a3d9-d83fb2f32219), read Dec 24, 2026.
// Keep copy grounded in that page: no invented numbers or facts, and no em dashes.
//
// Bot pictures are the painted profile avatars from "My Multi-AI Agent Setup"
// (public/images/multi-ai-agent-setup/avatars/*.webp), shown in the same sketched circle.

export type StepIcon = "thesis" | "database" | "log";

export type DetailCopy = {
  id: string;
  /** Short label used in the close button's accessible name. */
  label: string;
  /** Detail card title. */
  title: string;
  /** One sentence shown in the hover preview and at the top of the detail card. */
  oneLiner: string;
  /** What happens. */
  details: string[];
};

export type ResearchStep = DetailCopy & {
  /** Step number shown in the badge (1 to 4). */
  step: number;
  /** Even shorter label for compact card mode, so it fits on one line. Defaults to the main label. */
  cardLabel?: string;
  /** Step icon. Step 3 shows the three scan bots instead. */
  icon?: StepIcon;
};

export type ResearchBot = DetailCopy & {
  /** Tickers under the bot name, for the three scan bots. */
  tickers?: string;
  /** Italic sub-label under the name, for the lead bot. */
  subLabel?: string;
  avatar: string;
};

export type ResearchLoop = DetailCopy;

const AVATARS = "/images/multi-ai-agent-setup/avatars";

export const diagramTitle = "Building My AI Investment Research Team";
export const diagramLede =
  "How I set up AI agents that test company and market events against my written investment thesis and track key catalysts, risks, deals, and suppliers.";
export const diagramHint = "Click a bot or step to see how it works";

export const leadArrowLabel = "routes IR alerts";

/** Small notes saying which tool holds the records and which one runs the bots. */
export const toolNotes = {
  notion: "in Notion",
  grok: "run by Grok Bot",
};
/** Same painted Grok Bot as "My Multi-AI Agent Setup". */
export const grokBotArt = "/images/multi-ai-agent-setup/v3/raster/grok-bot.webp";

export const loopLabels = {
  reviews: "Weekday review + Sunday sweep",
  by: "by JMJ Capital",
};

export const steps: ResearchStep[] = [
  {
    id: "thesis",
    step: 1,
    label: "Thesis page",
    cardLabel: "Thesis",
    title: "1. Building out the thesis points, risks, catalysts, and watch metrics",
    oneLiner: "Before setting up any agents, I wrote a thesis page for each company I hold.",
    details: [
      "Each company has a central thesis page covering its overview, history, market landscape, thesis points, risks, and financial model.",
      "I organized each thesis around four questions: the thesis points (why I believe the company is undervalued), the metrics that would validate or challenge those points, the risks that could weaken or break them, and the dated catalysts that could shift the story.",
      "Writing down points that can be proven or disproven gives both me and my agents a concrete filter for what matters.",
    ],
    icon: "thesis",
  },
  {
    id: "database",
    step: 2,
    label: "Tracking databases",
    cardLabel: "Databases",
    title: "2. Building the database to track them all",
    oneLiner: "Everything else lives in separate Notion databases linked to each company.",
    details: [
      "Research Log: one row per material news item, filing, or earnings call, tagged to the thesis points it touches.",
      "Catalysts: dated events such as earnings calls, filings, orders, and policy decisions, each marked Upcoming, Happened, Slipped, or Cancelled.",
      "Watch List and Watch Log: metrics and signals tracked over time, with each check logged as a dated reading.",
      "Daily Scans: one row per bot per scan.",
      "Some investment bots also track other parts of the thesis, such as the customer pipeline, supply chain, and recent market deals.",
    ],
    icon: "database",
  },
  {
    id: "daily-scan",
    step: 3,
    label: "Daily scan",
    title: "3. Running the daily scans via Grok Bot",
    oneLiner: "Each weekday around 7 AM ET, a Grok Bot for each holding tests new news and filings against my thesis.",
    details: [
      "Monday's scan covers the weekend, and each scan picks up where the last one ended. JMJ Capital subscribes to each company's Investor Relations alerts and routes new SEC filings and press releases to the right ticker bot.",
      "Each bot reads a curated, locked source list: SEC filings (EDGAR), company press releases, industry trade press, regulatory and grid-operator sites, YouTube channels, podcasts, Substack, X accounts, group chats, and bookmarks.",
      "Each item is tested against my materiality rule and tagged to the thesis points it touches. Every item is labeled by source type (established fact, company claim, third-party view, or inference).",
      "I get the top 3 to 5 material items as Include/Dismiss decision cards sent in Grok Bot with a suggested pick, reason, thesis tags, and primary link. New Catalysts, Watch List items, or peer deals come on separate Add/Skip cards. On quiet days, the bot sends a short note instead of padding with weak items.",
    ],
  },
  {
    id: "research-log",
    step: 4,
    label: "Research Log",
    title: "4. Logging findings and changes to Notion",
    oneLiner: "Only items I click Include on become Research Log rows, after the primary source is verified.",
    details: [
      "Included items are checked against the primary filing or release and checked for duplicates before they are logged. Earnings previews are the one automatic exception.",
      "Each scan also logs a row in Daily Scans and updates existing Catalysts, Watch Log readings, and tracked suppliers or customers.",
      "New tracking rows are added only after I approve them on an Add/Skip card.",
      "Around earnings, the ticker bot writes a Research Log preview seven days before each call, with a test plan for each thesis point, then logs a post-call review within 24 hours.",
    ],
    icon: "log",
  },
];

export const leadBot: ResearchBot = {
  id: "jmj-capital",
  label: "JMJ Capital",
  subLabel: "Lead investment bot",
  title: "JMJ Capital: lead investment bot",
  oneLiner: "The lead investment bot. It reviews each ticker bot's daily scan, routes real-time alerts, and runs the weekly sweep.",
  details: [
    "It reviews each ticker bot's daily scan for accuracy and rule compliance.",
    "It subscribes to each company's Investor Relations alerts using its own email inbox and immediately routes new SEC filings and press releases to the right ticker bot for analysis.",
    "Each weekday at 10 AM ET, it reviews every ticker bot's scan.",
    "On Sunday, it runs a sweep to suggest process improvements that can be shared across the investment team.",
  ],
  avatar: AVATARS + "/jmj-capital.webp",
};

export const scanBots: ResearchBot[] = [
  {
    id: "eos-mafia",
    label: "Eos Mafia",
    tickers: "EOSE",
    title: "Eos Mafia: Eos Energy (EOSE)",
    oneLiner: "Covers Eos Energy (EOSE), a zinc-based energy storage company.",
    details: [
      "It runs the weekday news and filing scan.",
      "It tracks Eos's customer pipeline and supply chain.",
      "It logs catalysts and watch metrics against the EOSE thesis.",
    ],
    avatar: AVATARS + "/eos-mafia.webp",
  },
  {
    id: "neoclouds",
    label: "Neoclouds",
    tickers: "IREN, WULF, CIFR",
    title: "Neoclouds: IREN, TeraWulf, and Cipher Digital",
    oneLiner: "Covers my AI data center and infrastructure holdings (IREN, TeraWulf, and Cipher Digital).",
    details: [
      "It runs the weekday scan across filings, power and permitting news, and industry deals.",
      "It tracks peer sites, financings, and GPU pricing.",
    ],
    avatar: AVATARS + "/neoclouds.webp",
  },
  {
    id: "neuronetics",
    label: "Neuronetics",
    tickers: "STIM",
    title: "STIM: Neuronetics (STIM)",
    oneLiner: "Covers Neuronetics (STIM), a medical device and interventional psychiatry company that owns Greenbrook TMS.",
    details: [
      "It runs the weekday scan on filings, reimbursement policy, clinical competitors, and clinic operations against the STIM thesis.",
    ],
    avatar: AVATARS + "/neuronetics.webp",
  },
];

export const curatorBot: ResearchBot = {
  id: "noah",
  label: "Noah · Notion",
  subLabel: "Audits Notion each weekday",
  title: "Noah · Notion: workspace curator",
  oneLiner: "Owns the Notion workspace structure across all of my bots and audits the investment databases each weekday.",
  details: [
    "Role: He manages database schemas, views, templates, and shared skills so the records stay clean and consistent.",
    "Schedule: Each weekday, between the morning scans and JMJ Capital's review, he audits records created or updated since his last completed audit.",
    "Inputs: He checks thesis pages and their change logs, the investment databases, and shared skills for missing links, duplicates, and inconsistent records.",
    "Outputs: He sends each research bot one digest of issues in its own rows, and sends me a short summary only if there are issues or decisions.",
    "Limits: He does not rewrite another bot's research unless I ask, and he changes the workspace structure only after I approve the change.",
  ],
  avatar: AVATARS + "/noah.webp",
};

export const reviewLoop: ResearchLoop = {
  id: "review-loop",
  label: "Weekday review and Sunday sweep",
  title: "Feedback loop: weekday review and Sunday sweep",
  oneLiner: "JMJ Capital checks the scans each weekday and runs a Sunday sweep that feeds learnings back into the setup.",
  details: [
    "JMJ Capital reviews every ticker bot's daily scan for accuracy and rule compliance.",
    "Each weekday at 10 AM ET, it reviews every ticker bot's scan.",
    "On Sunday, it runs a sweep to suggest process improvements that can be shared across the investment team.",
  ],
};
