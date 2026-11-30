# Quality control

## Phase 2 — Market Intelligence (1.1)

| Check | Result |
|---|---|
| Type-check | ✅ no errors |
| Unit tests | ✅ 69 / 69 (16 new: benchmark, quantiles vs Excel, VAT/FX normalisation, evidence quality, staleness, URL safety, reflist/price-list CSV round trips, delete rules, format-1 backup compatibility) |
| End-to-end | ✅ 85 / 85 checks, stable across repeated runs (15 new market checks, overflow checks on 8 new screens in light & dark, autofocus regression check) |
| Dependencies | no new dependencies |

Verified through the UI: `javascript:` links rejected; bare domains stored as `https://`;
prices 8 / 10 / 14 → median 10,00 €, quartiles 9,00 / 12,00 €; own price 11 → +10 %, middle 50 %;
net-of-VAT median 8,06 €; evidence 1 / 2 sourced → after deleting the cited source the app warns
"used by 4 records", unlinks it, and reports 0 / 2; linked trend appears on the opportunity.

### Bug found and fixed in Phase 2: forms could drop typed values
Intermittent e2e failures on the deal figures were traced (with a 20-run stress test of the deal
form) to a real bug, not test timing: the form sheet autofocused its first field on a 60 ms timer,
and when the timer fired after the user had already moved to another field, focus jumped back and
the next keystrokes landed in the first field (e.g. transport cost stayed 0 and "150" was appended
to the title). Before the fix 4 / 20 stress runs saved wrong values; after it 0 / 40.
Fix: the sheet never moves focus once focus is inside it, and on touch screens it focuses the
dialog rather than a field. A fake-clock e2e check reproduces the old behaviour deterministically
(it fails on the old code and passes on the fix). The Phase 1 report below attributed these
failures to "test-timing races"; that diagnosis was wrong and is corrected here.

Refactor: delete clean-up moved from hand-written code to the declarative rule table; all Phase 1
cascade tests pass unchanged.

Phase 2 limitations
* Item matching in the price benchmark is by text; use consistent item names across competitors.
* Units/pack sizes are not normalised (compare "1L" with "1L"); put the size in the item name.
* VAT conversion uses one rate per comparison.
* No automatic reminders to refresh stale prices/insights yet (they are flagged, not scheduled).
* The mobile tab bar now has six items; labels are at the minimum comfortable size on a 375 px phone.

# Phase 1 quality control — 1.0 Foundation

Date: 2026-11-30 · Build: production (`npm run build`), 114.5 KB JS + 7.3 KB CSS gzipped.

## Results

| Check | Result |
|---|---|
| Type-check (`tsc -b`, strict) | ✅ no errors |
| Unit tests (`npm test`) | ✅ 53 / 53 passed |
| End-to-end (`npm run e2e`, Chromium, production build) | ✅ 53 / 53 checks passed (intermittent deal-figure failures were later traced to a real focus bug — fixed in Phase 2, see above) |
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
