# BUSINESS OS — 1.2 (Foundation · Market Intelligence · Business Execution)

A personal business operating system for an entrepreneur working across industries.
Greek interface, EUR by default, works offline, installs on iPhone, and keeps every byte of
business data **on your own device**.

## What works today

| Module | Status |
|---|---|
| **Κέντρο Ελέγχου** — Command Center | ✅ KPIs from real data, priorities, today's tasks, decisions (pending & due for review), weekly review, follow-ups, activity |
| **Ευκαιρίες** — Opportunity Intelligence | ✅ database, weighted scoring, demand/competition/capital/risk, comparison |
| **Οικονομικά** — Financial Intelligence | ✅ ledger, overview & charts, profit/margin, break-even, ROI, cash flow, pricing, scenarios |
| **Συμφωνίες** — Deal Intelligence | ✅ full deal costing, profitability, break-even price, risks, negotiation notes |
| **Σχέσεις** — Relationship Management | ✅ 5 contact types, communication history, follow-ups |
| **Αγορά & Ανταγωνισμός** — Market Intelligence | ✅ sources with reliability, industries, competitors & dated prices, price benchmark, trends & insights with evidence checks |
| **Εκτέλεση & Έργα** — Business Execution | ✅ objectives with key results, projects with budget & schedule health, tasks, milestones, decision journal with reviews, weekly review |
| Κέντρο Γνώσης — Knowledge Center | 🗓 planned (Phase 4) |

Planned modules appear only on the in-app **Οδικός χάρτης** (Roadmap) page — there are no
placeholder screens or dead buttons. Details: [`docs/ROADMAP.md`](docs/ROADMAP.md).

Across all implemented modules: create / edit / delete, persistence (IndexedDB), validation with
field-level messages, CSV export (Greek Excel or standard), CSV import with row-level error
report, full JSON backup & restore (merge or replace), optional AES-256 backup encryption.

The app ships **with no sample data**. Every figure is computed from what you enter.

## Quick start

```bash
cd business-os
npm ci
npm run dev            # http://localhost:5173
```

| Script | Does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Type-check + production build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | 89 unit tests (finance, market analysis, execution progress, parsing, CSV, storage, references, backup, encryption) |
| `npm run e2e` | Browser end-to-end test of the production build (needs Playwright + Chromium; `-- --shots` saves screenshots) |
| `npm run icons` | Re-render PNG icons from `public/icons/icon.svg` |

## Documentation

* [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — structure, decisions, trade-offs, security
* [`docs/FINANCE.md`](docs/FINANCE.md) — every formula, with worked examples
* [`docs/MARKET.md`](docs/MARKET.md) — Market Intelligence: provenance rules, price benchmark, evidence quality
* [`docs/EXECUTION.md`](docs/EXECUTION.md) — Business Execution: progress, schedule health, key results, budget, decision journal, weekly review
* [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — free hosting and iPhone installation
* [`docs/ROADMAP.md`](docs/ROADMAP.md) — phases for all eight modules
* [`docs/QA-REPORT.md`](docs/QA-REPORT.md) — quality control per phase and known limitations

## Privacy & security in one paragraph

No server, no account, no analytics, no third-party requests (enforced by a Content-Security-
Policy in production builds). Data lives in the browser's IndexedDB on each device. Backups are
files you control, optionally encrypted with a passphrase (PBKDF2 + AES-GCM, WebCrypto).
No paid APIs, no credentials in the code, no exchange rates or market data invented by the app.
