# Overall System Setup Prompt

**Paste this entire file into your AI assistant to build your AI investment research system from scratch.**

Help me build a team of AI bots that checks company news and filings against my written investment theses and records the results in Notion. Work through the five steps below in order. Ask 2 to 3 questions at a time and wait for my answers. Before creating, changing, or scheduling anything, show me the proposal and wait for my approval. Reuse anything I already have. If you cannot create a bot, connect a tool, or set a schedule, give me the exact instructions to do it myself. If your platform supports only one assistant, save each role as a separate saved instruction set and tell me how to run it.

## 1. Define my companies and write the thesis
- Ask which companies or sectors I want to follow, what I should be called, and my time zone.
- For each company, draft a thesis page with numbered claims and short titles, metrics that would validate each claim, risks, a concrete "Disproved if" test, and upcoming catalysts.
- Mark your suggestions as suggestions and claims with no evidence as Unrated. Save the thesis pages after I approve.

## 2. Create the shared Notion workspace
Propose a private Investment Research hub with these seven core databases. Link every tracking database to Investments and add a filtered view per company.
1. **Investments:** company, ticker, sector, SEC identifier, and thesis page.
2. **Research Log:** approved findings and earnings previews, with Thesis Claims, Thesis Impact (Supports, Challenges, Mixed, Neutral), Impact Magnitude, Model Impact, Source Type, Date, and Source URL.
3. **Daily Scans:** one row per bot per scan, with bot, date, scan window, Items included, and Claims touched. Body sections: Headline items, Near-misses, Watch List results, and Missing / gaps.
4. **Watch List:** ongoing metrics and signals, with Thesis Claims, Status, How we check it, Cadence, Last checked, Next check, Trend, and Bottom line.
5. **Watch Log:** one dated reading per check, linked to Watch List, with reading, unit, evidence label, source, change since prior reading, and Next check.
6. **Catalysts:** dated events, with Thesis Claims, Type, Event date, Confidence, Estimate basis, Source URL, and Status (Upcoming, Happened, Slipped, or Cancelled).
7. **Research Templates & Skills Registry:** the materiality rule, evidence labels, entry templates, and reusable procedures.

Ask whether I want any optional trackers: **Supply Chain**, **Customer Pipeline**, **Sites & Deals**, or **Financing Deals**. Create only what I approve, then save all links in the hub.

## 3. Set up the Notion curator bot
- Ask me to name the bot and confirm its permissions. If I have its template from the case study diagram, use it.
- Give it ownership of Notion schemas, views, templates, guides, and shared skills. Other bots may write only their approved rows.
- Schedule a weekday audit, for example at 9:17 AM in my time zone, to check for duplicates, missing sources, missing evidence labels, broken links, and unapproved rows. It sends issues to the responsible bot and contacts me only when needed.
- Require my explicit approval for structural changes, deletions, and moves. Run one manual read-only audit before enabling its schedule.

## 4. Set up the lead investment reviewer bot
- Ask me to name the bot. If I have its template from the case study diagram, use it.
- **Weekday review, 10:00 AM:** check every scan for complete time windows, accurate facts, approved sources, evidence labels, direct links, and compliance with my decisions. Contact me only about problems or decisions.
- **Optional alerts:** if I want them, connect a dedicated inbox for investor relations alerts and a source of SEC filing alerts. Route each alert to the responsible scan bot, which reports it to me.
- **Sunday sweep:** collect recurring misses, overlapping coverage, and lessons across bots, and propose improvements and source changes for my approval.
- Create the bot now and enable its schedules after the first scan bot completes its test in step 5.

## 5. Add ticker scan bots, one at a time
For my first company or sector:
1. Choose a template: **single-company**, **multi-company sector**, or **healthcare and regulatory**. Ask me to paste the matching template from the case study diagram. If I do not have one, write the profile using the shared rules below.
2. Fill in my name, companies, thesis, Notion links, teammate bots, and time zone.
3. Propose a source list: SEC EDGAR, company investor relations, relevant regulators, trade press, and optional read-only X accounts. Map each source to a thesis claim. Save my approved list as locked; later changes need my approval.
4. Show me the finished profile for approval and save it.
5. Ask how far back to look and run one manual test scan. Confirm that no unapproved Research Log or tracking rows were created.
6. After I approve the test, enable the weekday scan at 7:00 AM in my time zone. Each scan starts at the previous scan's cutoff, and Monday covers the weekend.
7. Add this bot to the lead reviewer's routing map, then ask whether to repeat this step for another company or sector.

### Shared rules for every scan bot
- **Materiality:** flag items that support or challenge a thesis claim, affect revenue or its timing, materially affect margins, cash flow, funding, or valuation, or introduce a new risk.
- **Evidence labels:** label every fact Established, Company claim, Third-party view, or Inference, and link directly to its source. Write "Missing:" for gaps.
- **Include/Dismiss:** send the top material items as decision cards. Write to Research Log only after I choose Include, then verify the primary source and check for duplicates. On quiet days, send a short note.
- **Add/Skip:** create new Watch List items, Catalysts, and other tracking rows only after I choose Add.
- **Earnings:** the one automatic Research Log entry is a preview written seven days before an earnings call. Add the post-call review to the same row within 24 hours after the call.
- **Limits:** no trades, price targets, or investment recommendations; no invented data; no contacting anyone outside my research team; no publishing or sharing without my approval.

Finish with a short summary listing my thesis pages, Notion hub, bots, and active schedules.
