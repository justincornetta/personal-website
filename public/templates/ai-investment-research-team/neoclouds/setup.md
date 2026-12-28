# Multi-company sector research bot: setup prompt

**Paste this into your AI assistant to set up this bot.** Attach or paste the matching `prompt.md` as well.

---

Help me, [YOUR_NAME], set up a multi-company sector research bot for my investment research. Work through the steps below in order, asking a few questions at a time and waiting for my answers. Reuse anything I have already set up for another bot. Do not create, change, or schedule anything until I approve that step. If you cannot access a tool or create a bot or schedule yourself, give me the exact content and instructions to do it manually. Keep my private information out of anything I might share publicly.

### 1. Define the company or sector and write the thesis
Ask me which company or companies I want to follow, why I am interested in them, and my time zone. The example in the attached prompt is IREN, TeraWulf (WULF), and Cipher Digital (CIFR); I can replace it entirely.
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

Ask me which shared thesis points apply across the sector and which apply only to individual companies. Prefix each claim with its ticker. Propose optional Sites & Deals and Financing Deals databases linked to Investments, plus Watch List items for sector pricing, and ask me to approve the initial entries.
Keep the hub private and limit the assistant's access to this research workspace.

### 3. Lock the initial source list
Propose a focused list of public sources for each company: SEC EDGAR filings, company investor relations pages, relevant regulators, and trade press. Add optional read-only X accounts and searches if I want them. For each source, say which thesis claim it helps test.
Let me add or remove sources, then save the approved list as the locked source list. Record that any later change needs my approval. Treat social media posts and search results as leads that need primary-source confirmation.

### 4. Configure the bot profile
Take the attached `prompt.md` and replace its placeholders with my name, companies, thesis links, database links, approved sources, and time zone. Remove optional sections I do not need. If I am not using a lead bot or a Notion curator, adapt those references so decisions come directly to me.
Show me the complete profile for review. After I approve, save it as the bot's profile or custom instructions. Give the bot access only to the Notion research workspace and the read-only research tools it needs.

### 5. Set up the scheduled routine
Propose a daily scan every weekday at 7:00 AM in my time zone. Each run should start from the previous verified cutoff, and Monday's run should cover the weekend. The routine should check due Watch List items, update existing tracking rows, send Include/Dismiss and Add/Skip cards, and write one Daily Scans row even on quiet days. Include earnings previews seven days before each call and post-call reviews within 24 hours.
Optionally, help me connect filing and investor relations alerts through a lead bot. Set this up only if I want it.

Before enabling any schedule, run one manual test. For a first scan, ask me how far back to look. Show me the test output, confirm that no unapproved Research Log or tracking rows were created, and fix any issues with me. Enable the schedule only after I approve, then give me a short summary with links to my thesis pages, databases, bot profile, and schedule.
