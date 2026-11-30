# Phase 1 quality control — 1.0 Foundation

Date: 2026-11-30 · Build: production (`npm run build`), 114.5 KB JS + 7.3 KB CSS gzipped.

## Results

| Check | Result |
|---|---|
| Type-check (`tsc -b`, strict) | ✅ no errors |
| Unit tests (`npm test`) | ✅ 53 / 53 passed |
| End-to-end (`npm run e2e`, Chromium, production build) | ✅ 53 / 53 checks passed (stable across repeated runs after fixing two test-timing races) |
| Dependency audit (`npm audit --omit=dev`) | ✅ 0 vulnerabilities (runtime deps: react, react-dom) |

### Financial calculations verified
Unit tests assert textbook values for every formula (see `docs/FINANCE.md`), including edge cases
(zero revenue/investment/quantity, unreachable break-even, total loss, negative volume, probability
normalisation, cent-exact sums like 0,10 + 0,20). The e2e test re-checks the same numbers through
the real UI:

* Ledger: 1.250,50 − 400 − 99,90 = **750,60 €** (entered in Greek notation)
* Break-even: fixed 10 000, price 50, variable 30 → **500 units**
* Opportunity: capital 12 000, revenue 5 000/month at 20 % → payback **12 months**; score
  100 × (3 × 1 + 13 × 0,5) ÷ 16 = **59**
* Deal: 100 × (12 − 8), transport 150, customs 50, 5 % commission → net profit **140,00 €**,
  break-even price **10,53 €**

### Data persistence, backup and restoration verified
* Records survive page reload (IndexedDB) and a second store instance (unit test).
* CSV export (Greek Excel dialect) → re-import updates the same 3 records, no duplicates.
* JSON backup → erase all → restore (replace) → identical data, persists after reload.
* Encrypted backup hides content, rejects a wrong passphrase, decrypts with the right one.
* Merge restore keeps the newer version of each record (unit test).
* The app loads **offline** with its data after the first visit (service worker + IndexedDB).

### Mobile responsiveness verified
iPhone 13 viewport (390 × 844, device emulation in Chromium), light and dark: 11 screens
(Command Center, Opportunities + detail, Finance overview, cash-flow tool, Deals + detail,
Contacts + detail, Settings, Roadmap) have **no horizontal overflow**; form sheets fit the screen.
Screenshots were reviewed by eye.

## Bugs found and fixed during QC

1. **Focus stealing in forms** — the modal's effect re-ran on every render and moved focus back
   to the first field while typing. Fixed (stable ref) and covered by an e2e check.
2. **Escape closed two stacked sheets** (confirmation over a form). Now only the topmost closes.
3. **Offline first launch** would have failed: hashed assets were not pre-cached. The service
   worker now pre-caches everything `index.html` references; covered by an e2e check.
4. Score shown as `59.4` (dot) in the Command Center → Greek formatting.
5. Phone layout: calculator toolbar wrapped, contact actions wrapped awkwardly, score table too
   tight, settings icon on its own row — all reworked.
6. Contact action tiles for missing phone/email were shown disabled → now hidden (no dead controls).

## Known limitations (1.0)

* **One device = one dataset.** No sync. Move data with backup/restore. Data is also separate per
  browser and per web address (e.g. `localhost` vs your deployed URL).
* **Merge restore does not propagate deletions**: a record deleted on device A reappears if you
  merge an older backup that still contains it. Use *Replace* when you want an exact copy.
* **iPhone storage eviction**: Safari may clear site data unused for weeks. Install to the Home
  Screen and keep recent backups.
* **Not yet tested on a physical iPhone / real Safari (WebKit).** Only Chromium was available in
  the build environment; layout was verified with iPhone device emulation. Please do a quick
  pass on your phone after deploying (install, add a record, close, reopen, export a backup).
* Transactions store one amount (no net/VAT/gross split); VAT appears only in the pricing tool.
* A deal has one currency and one product line.
* Exchange rates are manual and static; changing the base currency does not convert stored amounts.
* Follow-ups appear in the Command Center; no push notifications or calendar export yet.
* Activity log keeps the latest 500 events.
* After a new deployment the app may need to be closed and reopened to pick up the new version.
* CI runs type-check, unit tests and build; the browser e2e test runs locally (needs Playwright).
