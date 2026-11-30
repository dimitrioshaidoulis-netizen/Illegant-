# Financial calculations — reference

Every number BUSINESS OS shows is produced by a pure function in `src/finance/` and covered by
`src/finance/calc.test.ts`. This page is the human-readable specification. If the code and this
page ever disagree, that is a bug.

## Conventions

| Topic | Rule |
|---|---|
| Storage | Money is stored in **major units** (`12.5` = €12,50) with an ISO-4217 currency code. |
| Summation | Ledger totals are summed in **integer cents** (`sumMoney`) so `0,10 + 0,20 = 0,30` exactly. |
| Rounding | Half away from zero, at display/aggregation time only (`round(1.005) = 1.01`). |
| Ratios | Returned as fractions (`0.25` → shown as `25,0 %`). |
| Undefined results | `null`, shown as `—`. Never `0`, `Infinity` or `NaN` (e.g. margin on zero revenue). |
| Percent inputs | Typed as percents in the UI (`24` → 24 %), converted to fractions before calculation. |
| Input parsing | Greek (`1.234,56`) and international (`1,234.56`) notation are both accepted. A lone `,` is the decimal mark. A single `.` followed by exactly three digits after a non-zero integer part (`3.000`, `12.990`) is a thousands separator (Greek convention); any other single `.` (`12.5`, `0.125`) is a decimal point. Fields containing a dot show how the value was read. (Changed in 1.2 — 1.0/1.1 read `3.000` as 3.) |

## Multi-currency

* Each transaction, deal and opportunity keeps its own currency.
* Totals are expressed in the **base currency** (default EUR) using rates **you enter** in
  Settings: `1 <code> = rate × base`. Rates are never fetched or invented.
* A record without a rate is **excluded** from totals and the UI says how many were excluded.
* Deals and opportunities are computed in their own currency; only aggregate views convert.

## Ledger (Financial Intelligence → Overview, Command Center)

```
income   = Σ amount_in_base   (kind = income,  date within period, inclusive)
expense  = Σ amount_in_base   (kind = expense, date within period, inclusive)
net      = income − expense
margin   = net ÷ income                      (null if income = 0)
```

Transactions record the amount **as you want it to count** (the app does not split VAT per
transaction in 1.0 — see limitations). Monthly series are zero-filled; the 3-month trailing
average used to pre-fill cash-flow projections excludes the current, incomplete month.

## Profit & margin

```
profit   = revenue − costs
margin   = profit ÷ revenue           (margin on price)
markup   = profit ÷ costs             (markup on cost)
price for target margin m  = cost ÷ (1 − m)      e.g. cost 60, m 40 % → 100,00
price for markup k         = cost × (1 + k)      e.g. cost 60, k 40 % → 84,00
```

## Break-even

```
contribution / unit   = price − variable cost
contribution margin   = contribution ÷ price
break-even units      = fixed costs ÷ contribution      → rounded UP to whole units
break-even revenue    = break-even units × price        (unrounded units)
safety margin         = (expected units − BE units) ÷ expected units
```
If contribution ≤ 0 the break-even point does not exist and the app says so.
Test: fixed 10 000, price 50, variable 30 → 500 units, €25 000.

## ROI & payback

```
net gain        = total return − investment          (total return includes capital recovered)
ROI             = net gain ÷ investment
annualised ROI  = (1 + ROI)^(12 ÷ months) − 1        (compounded; null if ROI ≤ −100 %)
payback months  = investment ÷ (total return ÷ months)   (assumes even monthly returns)
```
Test: invest 10 000, return 12 000 over 6 months → ROI 20 %, annualised 44 %, payback 5 months.

## Cash-flow projection

```
inflow_m   = monthly inflow  × (1 + inflow growth)^(m − 1)
outflow_m  = monthly outflow × (1 + outflow growth)^(m − 1)
balance_m  = balance_(m−1) + inflow_m − outflow_m  (+ one-off amount in its month; negative = payment)
```
Horizon is clamped to 1–60 months. The app reports closing balance, lowest balance and the first
month the balance turns negative.

## Pricing simulator

```
gross price   = net price × (1 + VAT)
margin        = (net price − unit cost) ÷ net price
markup        = (net price − unit cost) ÷ unit cost
profit        = (net price − unit cost) × volume − fixed costs
price point:  price' = price × (1 + Δ),  volume' = volume × max(0, 1 + elasticity × Δ)
```
VAT defaults to 24 % (Greek standard rate) and must be checked per product — reduced rates
exist. Elasticity is **your assumption** (a linear model), not a market forecast.

## Scenario analysis

```
variable costs  = revenue × variable cost %
profit          = revenue − variable costs − fixed costs
weight          = probability ÷ Σ probabilities       (normalised if they don't sum to 100 %)
expected profit = Σ weight × profit
spread          = best profit − worst profit
```

## Deal profitability

```
revenue         = selling price × quantity
purchase cost   = purchase price × quantity
commission      = revenue × c %   (percent type)   |   fixed amount (fixed type)
capital outlay  = purchase cost + transport + Σ additional expenses
total costs     = capital outlay + commission
net profit      = revenue − total costs
margin          = net profit ÷ revenue
ROI on capital  = net profit ÷ capital outlay
profit / unit   = net profit ÷ quantity
break-even selling price (per unit):
    percent commission:  capital outlay ÷ (quantity × (1 − c %))
    fixed commission:    (capital outlay + commission) ÷ quantity
```
Test: 100 units, buy 8, sell 12, transport 150, customs 50, commission 5 % →
revenue 1 200, commission 60, net profit 140, margin 11,7 %, ROI 14 %, break-even 10,53.

Automatic warnings (derived only from your numbers): loss-making; margin < 10 %; selling price
within 5 % of break-even; declared risk ≥ 4/5; no transport cost entered.

## Opportunity score

Eight criteria rated 1–5, where **5 is always the favourable end** (e.g. competition 5 = little
competition; capital 5 = very low capital need).

```
normalised_i = (rating_i − 1) ÷ 4                 (1 → 0, 5 → 1)
score        = 100 × Σ(w_i × normalised_i) ÷ Σ w_i   (one decimal)
```
Default weights: demand 3, margin 3, competition 2, capital 2, risk 2, fit 2, scalability 1,
speed 1 (editable in Settings; 0 removes a criterion). Bands: ≥ 70 strong, ≥ 45 worth
investigating, below that weak. The detail page shows each criterion's contribution.

Estimates on an opportunity are yours: `annual profit = monthly revenue × margin % × 12`,
`payback = capital ÷ (annual profit ÷ 12)`.
