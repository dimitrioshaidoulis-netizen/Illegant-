# Architecture — BUSINESS OS 1.0 Foundation

## Shape of the system

```
index.html ─ main.tsx ─ App (shell, hash router)
                         │
          ┌──────────────┼───────────────────────────────┐
          ▼              ▼                               ▼
   modules/*        ui/ (design system)            app/ (hooks, actions)
   command           primitives, sheet, charts      useCollection, useSettings,
   opportunities     icons, labels, styles.css      saveRecord, deleteRecord,
   finance                                          downloadFile, exportCsv
   deals
   relationships
   market
   execution
   settings, roadmap, more (phone)
          │
          ▼
   core/  ── store.ts (repository: cache + validation + activity log + cascades)
          ── schema.ts (one declarative schema per collection)
          ── references.ts (declarative links + delete rules → planDelete)
          ── db.ts (IndexedDB backend | memory backend)
          ── backup.ts (JSON backup, AES-GCM encryption, validation, merge)
          ── csv.ts (schema-driven CSV, two dialects)
          ── money.ts, util.ts, types.ts
   finance/ ─ calc.ts, deal.ts, scoring.ts, ledger.ts (pure functions, fully tested)
   market/  ─ analysis.ts (price benchmark, evidence quality, landscape; pure, tested)
   execution/ ─ progress.ts (project/objective progress, schedule health, budget, weekly facts; pure, tested)
```

Dependencies flow downward only: `finance/` and `core/` never import from `ui/` or `modules/`.
That keeps the business logic testable in Node without a browser.

## Key decisions and trade-offs

### 1. Local-first, no server
All data lives in the browser's **IndexedDB** on the user's device. There is no backend, account,
or API key.
* **Why:** zero recurring cost, works offline, nothing to breach server-side, instant.
* **Trade-off:** no automatic sync between devices. Mitigated by JSON backup/restore (with merge)
  and documented as the top roadmap item for a later phase (optional, user-controlled sync).

### 2. React + TypeScript + Vite, and nothing else at runtime
Runtime dependencies: `react`, `react-dom`. Dev: `vite`, `typescript`, `vitest`, `fake-indexeddb`.
No router, state, UI, chart, date, CSV or validation libraries — each of those is a small,
tested module here (hash router ≈ 20 lines; CSV ≈ 150; validation ≈ 200; charts ≈ 150).
* **Why:** fewer supply-chain risks, no upgrade churn, ~115 KB gzipped total.
* **Trade-off:** we own more code. It is covered by unit and e2e tests.

### 3. One schema per collection drives validation, CSV and restore
`core/schema.ts` declares fields once. The same declaration validates form input, coerces CSV
cells, sanitises restored backups and defines CSV columns. Unknown fields are dropped (no junk or
prototype pollution in storage).

### 4. Repository with write-through cache
`Store` loads every collection once at start-up (personal-scale data), serves synchronous reads to
React via `useSyncExternalStore`, and on writes: validate → persist (IndexedDB transaction) →
update cache → notify. The UI never shows unsaved data.

### 4b. Declarative referential integrity (added in Phase 2)
Every link between collections is one line in `core/references.ts` with its delete rule:
`cascade` (a contact's interactions and follow-ups go with it), `nullify` (a transaction keeps
existing without its deal — the money still happened), `remove` (an insight drops a deleted source
from its list), or `listref` (a price observation's source is cleared). `planDelete` is a pure
function that turns a delete into the exact deletes/updates (following cascades recursively and
merging several changes to the same record); the store applies the plan. Adding a module means
adding rules, not editing delete code. `countReferrers` powers "used by N records" warnings.

### 5. Hash routing
`#/deals/<id>` works on any static host with no rewrite rules (GitHub Pages, Netlify, Cloudflare
Pages, even a file share) and survives iOS home-screen launches.

### 6. Money as numbers, sums in cents
Values are stored as JS numbers in major units for readability in exports; aggregation is done in
integer cents and rounding is explicit and tested. Calculations return `null` for undefined
results instead of `0`/`Infinity`. See `docs/FINANCE.md`.

### 7. Honest multi-currency
No exchange-rate API (would be a paid or rate-limited dependency and could silently be wrong).
Users enter the rates they actually use; anything without a rate is excluded and flagged.

### 8. PWA with a hand-written service worker
`public/sw.js` (≈ 50 lines): network-first for navigations (new deployments arrive), cache-first
for hashed assets. Business data never goes through the service worker.

### 9. Security posture
* Production builds carry a strict Content-Security-Policy (`default-src 'self'`, no third-party
  origins, `connect-src 'self'`): the app cannot send data anywhere.
* All rendering goes through React (escaped by default); no `dangerouslySetInnerHTML`.
* Optional backup encryption: PBKDF2-SHA256 (310 000 iterations) → AES-256-GCM via WebCrypto.
* CSV export neutralises spreadsheet formulas (`=`, `+`, `-`, `@` prefixes) and import reverses it.
* Imports are size-limited, fully validated, and reported row by row before anything is written.
* `navigator.storage.persist()` is requested to reduce the chance of eviction.
* No credentials, tokens or tracking anywhere in the code.

### 10. Design system
Hand-written CSS with tokens on `:root`, separately tuned light and dark palettes (system / light
/ dark preference), system font stack (SF Pro on Apple devices, Greek-capable everywhere),
tabular figures for money, inset grouped lists, bottom tab bar and bottom sheets on phones,
sidebar on desktop, safe-area insets for the iPhone notch/home indicator, reduced-motion support.
Chart colours come from a CVD-validated categorical pair.

## Data model (v1)

| Collection | Purpose |
|---|---|
| `opportunities` | Ideas with 8 ratings, estimates, market/competition/risk notes, sources |
| `transactions` | Income/expense ledger, optional links to a contact and a deal |
| `calculations` | Saved calculator inputs (break-even, ROI, cash flow, pricing, scenarios, profit) |
| `deals` | Deal costing: prices, quantity, transport, extra expenses, commission, risk, notes, parties |
| `contacts` | Customers, suppliers, investors, partners, professional contacts |
| `interactions` | Communication history per contact |
| `followups` | Dated follow-up actions per contact |
| `priorities` | Today / week / month priorities (Command Center) |
| `decisions` | Pending decisions and the decision journal |
| `sources` | Research sources with type, dates and reliability (Market Intelligence) |
| `industries` | Industry profiles |
| `competitors` | Competitors, positioning, threat, dated price observations, linked opportunities |
| `insights` | Market trends and commercial insights with sources, confidence, impact, links |
| `objectives` | Objectives with key results (start / target / current) |
| `projects` | Projects: status, priority, dates, budget, links to objective and opportunity |
| `milestones` | Dated milestones of a project |
| `tasks` | Tasks, standalone or in a project |
| `reviews` | Weekly reviews with a stored snapshot of the week's facts |

Phase 3 also added `projectId` to transactions and decisions, and `expected`, `reviewAt`, `review`,
`dealId` to decisions; settings gained `mobileTabs`.
| `activity` | Last 500 create/update/delete/import/restore events |
| `meta.settings` | Base currency, theme, FX rates, scoring weights, last backup time |

Schema migrations: IndexedDB `DB_VERSION` (now 3) + additive `onupgradeneeded`; new fields get
defaults through the schema when old records are read or restored (e.g. `opportunities.industryId`
→ `null`). Backups carry a `format` number (now 3); older formats restore, newer formats are refused
rather than half-imported.

New field types in Phase 2: `url` (only http/https; bare domains get `https://`) and `reflist`
(deduplicated list of ids, exported to CSV as `id1; id2`).

## Testing

* `npm test` — 89 unit tests: every formula, number/date parsing, schema validation, CSV round
  trips in both dialects, IndexedDB persistence across instances, cascade deletes, backup
  replace/merge, encryption and wrong-passphrase handling; market price benchmark, quantiles,
evidence quality, URL safety, reference rules and backward-compatible backups; execution progress,
schedule health, key results, budget conversion, task grouping, weekly facts by local date.
* `npm run e2e` — browser test of the production build (Playwright Chromium): data entry in all
  five modules with exact expected figures, reload persistence, CSV export → re-import,
  backup → erase → restore, encrypted backup, focus stability while typing, a full market
  research flow (sources, industry, competitors with prices, benchmark figures, insights, linking,
  source deletion), offline launch, and no horizontal overflow on an iPhone-sized screen in light
  and dark mode, plus a fake-clock regression test for form focus, a full execution flow
  (objective → project → tasks → budget → decision review → weekly review → priorities) and the
  configurable phone tab bar (120 checks).
