# Market Intelligence — reference

Phase 2 module («Αγορά & Ανταγωνισμός»). Code: `src/market/analysis.ts` (pure functions, tested in
`src/market/market.test.ts`) and `src/modules/market/` (UI).

## Principle: provenance over volume

BUSINESS OS never fetches, scrapes, estimates or invents market data. The module organises what
**you** record and makes the quality of that evidence visible:

* Every trend or insight can cite one or more **sources**; uncited ones are flagged «Χωρίς πηγή».
* Every competitor price is **dated** and can cite a source.
* Anything recorded more than **12 months** ago is flagged as possibly outdated.
* Source links accept only `http(s)` (a bare domain becomes `https://…`); `javascript:`/`data:`
  links are rejected. Links open in a new tab with `noopener noreferrer`; the app itself makes no
  requests to them (the production CSP forbids it).
* Opportunity scores are **not** changed automatically by market data. The opportunity page shows
  the linked evidence next to your ratings; you decide.

## Records

| Collection | Holds | Links |
|---|---|---|
| `sources` | Title, type (website, report, statistics, news, interview, field observation, other), URL, publisher, published / accessed dates, reliability 1–5, notes | cited by insights and price observations |
| `industries` | Summary, customers & needs, market size, growth, regulation, key success factors (free text — write figures with their source) | competitors, insights, opportunities |
| `competitors` | Positioning (budget / mid / premium / luxury / unknown), channels, offering, strengths, weaknesses, threat 1–5, **price observations**, notes | industry, opportunities |
| `insights` | Kind (trend / insight), title, analysis, direction (trends), confidence, impact 1–5, date | sources, industry, competitors, opportunities |

Reliability scale used in the UI: 5 official statistics / audited data · 4 good · 3 reputable
media or sector report · 2 weak · 1 unverified or anecdotal.

Deleting a source, industry, competitor or opportunity never deletes the records that point to
it; the link is removed (see `src/core/references.ts`). The confirmation says how many records use it.

## Price benchmark (Αγορά → Τιμές)

For a search text (matched accent- and case-insensitively against observed item names):

1. **Latest observation per competitor** — older ones are kept as history but not compared.
2. **Currency** — converted to the base currency with your rates; observations in a currency
   without a rate are excluded and counted.
3. **VAT basis** — each observation records whether it included VAT. To compare like with like:
   ```
   net basis:    value = price ÷ (1 + VAT)   if the observation included VAT
   gross basis:  value = price × (1 + VAT)   if the observation excluded VAT
   ```
   The VAT rate is an input (default 24 %, Greek standard rate — check your product's rate).
4. **Statistics** on the comparable values:
   ```
   min, max, mean
   quantile(q) on sorted values v₀…vₙ₋₁:  pos = (n − 1)·q;  v[⌊pos⌋] + (v[⌈pos⌉] − v[⌊pos⌋])·(pos − ⌊pos⌋)
   p25 = quantile(0.25), median = quantile(0.5), p75 = quantile(0.75)
   ```
   This is linear interpolation — identical to Excel's `PERCENTILE.INC` / `QUARTILE.INC`.
5. **My price** (optional):
   ```
   vs median          = (my price − median) ÷ median
   priced below me    = count(values < my price)
   band               = below min | lower quartile (< p25) | middle 50 % (p25…p75) | upper quartile (> p75) | above max
   ```
   With fewer than 3 prices the page warns that the sample is too small for conclusions.

Worked example (tested end-to-end): prices with VAT 8 / 10 / 14 → median 10,00, p25 9,00,
p75 12,00. My price 11 → +10 % vs median, middle 50 %. On a net basis at 24 % the median is
10 ÷ 1,24 = 8,06.

## Evidence quality (Αγορά → Επισκόπηση)

```
sourced            = insights citing ≥ 1 source that still exists
sourced share      = sourced ÷ all insights
stale              = insights dated more than 365 days before today
average reliability= mean reliability of the DISTINCT sources cited by insights
unused sources     = sources cited by no insight and no price observation
```

## Competition map

Competitors placed by price positioning (columns) and your threat rating (rows: high = 4–5,
medium = 3, low = 1–2). It is a picture of your own assessments, not a measurement.

## Link with opportunities

* An opportunity can be linked to a researched industry (opportunity form).
* Competitors and insights can be linked to opportunities.
* The opportunity page shows a «Έρευνα αγοράς» section: the industry, competitors linked to the
  opportunity or to its industry (with average threat), and linked insights with their citation
  status.

## Import / export

All four collections export and import as CSV (Settings → CSV). Lists of links are written as
`id1; id2`; price observations as a JSON column, so an export re-imports losslessly. Full JSON
backups include them (backup format 2; format-1 backups from 1.0 still restore).
