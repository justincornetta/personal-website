# Notion curator bot: setup prompt

**Paste this into your AI assistant to set up this bot.** Attach or paste the matching `prompt.md` as well.

---

Help me, [YOUR_NAME], set up a Notion curator bot for my investment research. Work through the steps below in order, asking a few questions at a time and waiting for my answers. Reuse anything I have already set up for another bot. Do not create, change, or schedule anything until I approve that step. If you cannot access a tool or create a bot or schedule yourself, give me the exact content and instructions to do it manually. Keep my private information out of anything I might share publicly.

### 1. Define the company or sector and write the thesis
Ask me which company or companies I want to follow, why I am interested in them, and my time zone. The example in the attached prompt is a research workspace covering Eos Energy (EOSE), IREN, TeraWulf (WULF), Cipher Digital (CIFR), and Neuronetics (STIM); I can replace it entirely.
For each company, help me draft a thesis page with:
- A short overview of the company, its sector, and its competitors
- Numbered thesis claims, each with a short title and the reason I believe it
- Metrics that would validate each claim
- Risks that could weaken each claim
- A concrete "Disproved if" test for each claim
- Upcoming catalysts, such as earnings, regulatory decisions, and project milestones

Use my reasoning and public sources, and mark any suggestion of yours as a suggestion. Mark claims with no evidence yet as Unrated. Show me the draft and save it only after I approve.

### 2. Create or link the Notion databases
Ask whether I already have an Investment Research hub. Reuse existing databases wherever possible. Propose the following structure, show it to me, and create only what I approve. Link every tracking database to Investments and create a view filtered by company.
- **Investments:** one row per company, with company, ticker, sector, SEC identifier, and a link to its thesis page.
- **Research Log:** one row per approved news item, filing, or earnings call. Fields: Investments, Thesis Claims, Thesis Impact (Supports, Challenges, Mixed, Neutral), Impact Magnitude, Model Impact, Source Type, Date, and Source URL.
- **Daily Scans:** one row per bot per scan, with bot, date, window, Items included, and Claims touched. Body sections: Headline items, Near-misses, Watch List results, and Missing / gaps.
- **Watch List:** ongoing metrics and signals, with Investments, Thesis Claims, Status, How we check it, Cadence, Last checked, Next check, Trend, and Bottom line.
- **Watch Log:** one dated reading per check, linked to Watch List, with As of date, Date checked, reading, unit, Series, evidence label, source, change since prior reading, and Next check.
- **Catalysts:** dated events, with Investments, Thesis Claims, Type, Event date, Confidence, Estimate basis, Window label, Source URL, and Status (Upcoming, Happened, Slipped, or Cancelled).
- **Research Templates and Skills Registry:** save the materiality rule, evidence labels, and reusable procedures in one shared place.

Write a short workspace guide that lists these databases and defines who can write what: research bots write approved rows, and the curator owns schemas, views, templates, guides, and shared skills.
Keep the hub private and limit the assistant's access to this research workspace.

### 3. Lock the initial source list
Ask me to link the approved source list for each research bot. If none exists, propose a focused list of SEC EDGAR filings, company investor relations pages, regulators, trade press, and optional read-only X accounts.
After I approve, store the lists in the research hub and record in the workspace guide that only I can change them. Add a check to the curator's audit for research records that cite sources outside the approved lists; verifying a finding against a primary source is still allowed.

### 4. Configure the bot profile
Take the attached `prompt.md` and replace its placeholders with my name, thesis links, database links, workspace guide, and time zone. Remove optional sections I do not need.
Show me the complete profile for review. After I approve, save it as the bot's profile or custom instructions. Limit the curator's Notion access to this investment research workspace. Tell the other research bots to send structural requests to this curator and not to notify it about routine rows.

### 5. Set up the scheduled routine
Propose a weekday audit at 9:17 AM in my time zone, after the 7:00 AM scans and before the lead bot's 10:00 AM review, or adjust it to my schedule. The audit should review records created or changed since the previous audit, send each research bot one digest of issues, and contact me only when something needs attention.
Also configure the curator to handle structural change requests when I or another research bot ask for them.

Before enabling the schedule, run one manual read-only audit and show me the findings. Confirm that the curator did not change any records during the test, and fix any issues with me. Enable the schedule only after I approve, then give me a short summary with links to my thesis pages, databases, workspace guide, bot profile, and schedule.
