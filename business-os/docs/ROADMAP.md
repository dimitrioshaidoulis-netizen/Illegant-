# Development roadmap

Status legend: ✅ implemented in 1.0 · 🔜 next phase · 🗓 planned

## Phase 1 — Foundation (this release) ✅

| Module | Implemented |
|---|---|
| Platform | IndexedDB storage, validation, activity log, JSON backup/restore (merge or replace, optional AES-256 encryption), CSV import/export (two dialects), PWA/offline, light/dark, Greek UI, EUR default with user-entered FX rates |
| Command Center | Month/YTD KPIs from real transactions, open-deal pipeline, active opportunities, priorities (today/week/month), pending decisions + decision journal, due follow-ups, recent activity |
| Opportunity Intelligence | Opportunity database, 8-criterion weighted scoring with editable weights and per-criterion contribution, demand/competition/capital/risk notes, sources, estimates (annual profit, payback), 2–4-way comparison, CSV |
| Financial Intelligence | Income/expense ledger with categories, links to contacts/deals, period overview, 12-month chart + table, category breakdown; calculators: profit & margin, break-even, ROI/payback, cash-flow projection (pre-fill from ledger), pricing simulator (VAT, elasticity), scenario analysis; saved calculations |
| Deal Intelligence | Purchase/selling price, quantity, transport, itemised extra expenses, percent/fixed commission, net profit, margin, ROI on capital, break-even price, automatic warnings, risk level and notes, negotiation notes, supplier/buyer links, duplicate deal, post to ledger |
| Relationship Management | Five contact types, communication history timeline, follow-ups with quick dates, linked deals and transactions, call/email shortcuts, CSV |

## Phase 2 — Market Intelligence ✅

* Research sources with type, dates and reliability; every trend/insight cites sources and is
  flagged when it doesn't, or when it is older than 12 months.
* Industry profiles; competitor database (positioning, channels, offering, strengths, weaknesses,
  threat); dated competitor price observations with sources.
* Price benchmark: latest price per competitor, FX and VAT normalisation, median & quartiles,
  position of your own price. Competition map (positioning × threat).
* Links to opportunities (industry, competitors, insights) shown on the opportunity page.
* Declarative referential integrity for all collections. Details: `docs/MARKET.md`.

Still open from the original Phase 2 list (moved to Phase 2b):
* Periodic "re-check" reminders for stale prices and insights; local attachments for sources.

## Phase 2b — Depth in existing modules 🔜

* Finance: budgets per category with variance, recurring transactions, VAT per transaction
  (net / VAT / gross), simple P&L by month and quarter, receivables/payables.
* Deals: multiple line items per deal, separate purchase and sale currencies with locked rate,
  attachments (stored locally).
* Relationships: `.ics` export of follow-ups to the iPhone calendar, duplicate detection on import.

## Phase 3 — Business Execution 🗓

* Projects, objectives, tasks, milestones, progress tracking.
* Decision journal moves here (from the Command Center) with links to projects and deals.
* Weekly review workflow surfaced in the Command Center.

## Phase 4 — Knowledge Center 🗓

* Personal notes and lessons learned (linked to deals/opportunities/projects).
* Commercial terminology (Greek/English glossary) and business frameworks written for the user.
* Full-text search across all modules.

## Phase 5 — Multi-device (optional) 🗓

* Opt-in sync with end-to-end encryption using a free tier or self-hosted store (e.g. a user's
  own WebDAV / cloud drive file), keeping local-first as the default.
* Optional app lock (passphrase / WebAuthn) for shared devices.

## Engineering backlog

* Component-level tests for forms (currently covered by e2e).
* Lazy-load the finance calculators to reduce initial bundle.
* Background backup reminder when the last backup is older than N days.
