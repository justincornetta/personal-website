// "Building My AI Investment Research Team": the Option B workflow diagram (4 steps, the 4 investment bots,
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
  /** Tools, bots, and databases involved. */
  involves: string[];
  /** Concrete examples from the case study. */
  examples: string[];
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

export const loopLabels = {
  weekday: "Weekday review",
  center: "run by JMJ Capital",
  sunday: "Sunday sweep",
  card: "Weekday review + Sunday sweep",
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
    involves: ["Me (Justin)", "Notion thesis page for each company"],
    examples: [
      "Eos thesis point EOSE-T2: Eos's zinc-based Z3 battery offers meaningful differentiation on safety, duration, and domestic supply.",
      "Neuronetics thesis point STIM-N4: Accelerated TMS widens demand and chair use.",
      "Neoclouds thesis points IREN-H5 (pricing power) and IREN-I2 (GPU useful life).",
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
    involves: [
      "Notion databases: Research Log, Catalysts, Watch List, Watch Log, Daily Scans",
      "Noah, Notion Organizer: manages database schemas, views, and templates, and audits the investment databases each weekday",
    ],
    examples: [
      "For Neuronetics, the Supply Chain database tracks AdvancedMD, which Greenbrook clinics use for electronic health records and billing.",
      "After Neuronetics said on its Q3 2026 call that it had submitted an FDA 510(k) for an accelerated TMS protocol, I added it to the Watch List.",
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
      "Each item is tested against my materiality rule and tagged to the thesis points it touches. Every item is labeled by source type (established fact, company claim, third-party view, or inference), and items that cut against the thesis go through a thesis-challenger skill.",
      "I get the top 3 to 5 material items as Include/Dismiss decision cards with a suggested pick, reason, thesis tags, and primary link. New Catalysts, Watch List items, or peer deals come on separate Add/Skip cards. On quiet days, the bot sends a short note instead of padding with weak items.",
    ],
    involves: [
      "Grok Bot",
      "Eos Mafia (Eos Energy, EOSE)",
      "Neoclouds (IREN, TeraWulf, Cipher Digital)",
      "STIM (Neuronetics)",
      "JMJ Capital, the lead investment bot",
    ],
    examples: [
      "On December 15, the STIM bot spotted FDA 510(k) K262796, cleared two days earlier, before Neuronetics announced it.",
      "The Monday, December 21 STIM scan caught the December 17 AdvancedMD outage, a supplier tracked in the Supply Chain database.",
      "On December 4, Eos Mafia found that neither Ayr nor Busby, two UK projects expected to use Eos Z3 batteries, was selected in Ofgem's Window 1 decision.",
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
    involves: ["Notion: Research Log, Daily Scans, Catalysts, Watch Log", "My Include/Dismiss and Add/Skip decisions"],
    examples: [
      "Weekly GPU spot pricing readings from the Neoclouds bot are logged over time, so a noisy market can turn into a directional signal.",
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
  involves: ["Grok Bot", "Eos Mafia, Neoclouds, and STIM", "Company Investor Relations alerts"],
  examples: [
    "A real-time IR alert from Eos Mafia on December 22 reported that a buyer committed to purchase $150 million to $165 million of Eos's Section 45X production tax credits, marked Supports with caveats.",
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
    involves: ["Grok Bot", "Notion: Research Log, Catalysts, Watch List, Watch Log"],
    examples: [
      "On December 4, it found that neither Ayr nor Busby, two UK projects expected to use Eos Z3 batteries, was selected in Ofgem's Window 1 decision, which challenged EOSE-T2 (product differentiation).",
      "Its December 10 decision card flagged 12.3 GWh of long-duration storage awarded in Australia, with every battery winner lithium-ion at about 10 hours.",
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
    involves: ["Grok Bot", "Notion: Research Log, Watch List, Watch Log"],
    examples: [
      "Every week, it tracks rental pricing across NVIDIA's B300, B200, H200, and H100 GPUs using the Ornn Compute Price Index, GetDeploying, and Polymarket compute forwards.",
      "A December 23 decision card asked whether to include NUAI's 180 MW powered land lease ($5.20B, 15 years) in the Research Log.",
    ],
    avatar: AVATARS + "/neoclouds.webp",
  },
  {
    id: "neuronetics",
    label: "Neuronetics",
    tickers: "STIM",
    title: "STIM: Neuronetics (STIM)",
    oneLiner: "Covers Neuronetics (STIM), a medical device and behavioral health company that owns Greenbrook TMS.",
    details: [
      "It runs the weekday scan on filings, reimbursement policy, clinical competitors, and clinic operations against the STIM thesis.",
    ],
    involves: ["Grok Bot", "Notion: Research Log, Catalysts, Watch List, Supply Chain"],
    examples: [
      "On December 15, it spotted FDA 510(k) K262796, cleared two days earlier, before Neuronetics announced the accelerated TMS clearance.",
      "The Monday, December 21 scan caught the December 17 AdvancedMD outage. AdvancedMD is tracked in the Supply Chain database as the provider Greenbrook clinics use for electronic health records and billing.",
    ],
    avatar: AVATARS + "/neuronetics.webp",
  },
];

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
  involves: ["JMJ Capital, the lead investment bot", "Eos Mafia, Neoclouds, and STIM"],
  examples: [],
};
