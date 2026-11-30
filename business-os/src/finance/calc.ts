/**
 * Core financial formulas. Pure functions, no I/O, no hidden assumptions.
 * Every formula is documented in docs/FINANCE.md and covered by calc.test.ts.
 *
 * Conventions: ratios are returned as fractions (0.25 = 25 %). A result is `null`
 * when it is mathematically undefined (e.g. margin on zero revenue) — never 0 or Infinity.
 */

const safeDiv = (a: number, b: number): number | null => (b === 0 || !Number.isFinite(b) ? null : a / b);

/* ---------- Profit & margin ---------- */

export interface ProfitResult {
  revenue: number;
  costs: number;
  profit: number; // revenue − costs
  marginPct: number | null; // profit / revenue
  markupPct: number | null; // profit / costs
}

export function profitAndMargin(revenue: number, costs: number): ProfitResult {
  const profit = revenue - costs;
  return {
    revenue,
    costs,
    profit,
    marginPct: safeDiv(profit, revenue),
    markupPct: safeDiv(profit, costs),
  };
}

/** Price needed to reach a target margin on price: price = cost / (1 − margin). */
export function priceForMargin(unitCost: number, targetMargin: number): number | null {
  if (targetMargin >= 1) return null;
  return unitCost / (1 - targetMargin);
}

/** Price from a markup on cost: price = cost × (1 + markup). */
export function priceForMarkup(unitCost: number, markup: number): number {
  return unitCost * (1 + markup);
}

/* ---------- Break-even ---------- */

export interface BreakEvenResult {
  contributionPerUnit: number; // price − variable cost
  contributionMarginPct: number | null; // contribution / price
  breakEvenUnits: number | null; // fixed / contribution (null if contribution ≤ 0)
  breakEvenUnitsRounded: number | null; // ceil — whole units actually required
  breakEvenRevenue: number | null; // breakEvenUnits × price
  safetyMarginPct: number | null; // (expected − BE units) / expected units
}

export function breakEven(input: { fixedCosts: number; unitPrice: number; unitVariableCost: number; expectedUnits?: number }): BreakEvenResult {
  const { fixedCosts, unitPrice, unitVariableCost, expectedUnits } = input;
  const contribution = unitPrice - unitVariableCost;
  const reachable = contribution > 0;
  const units = reachable ? fixedCosts / contribution : null;
  return {
    contributionPerUnit: contribution,
    contributionMarginPct: safeDiv(contribution, unitPrice),
    breakEvenUnits: units,
    breakEvenUnitsRounded: units === null ? null : Math.ceil(units - 1e-9),
    breakEvenRevenue: units === null ? null : units * unitPrice,
    safetyMarginPct: units === null || !expectedUnits ? null : (expectedUnits - units) / expectedUnits,
  };
}

/* ---------- ROI & payback ---------- */

export interface RoiResult {
  netGain: number; // totalReturn − investment
  roiPct: number | null; // netGain / investment
  annualizedRoiPct: number | null; // (1 + roi)^(12 / months) − 1
  paybackMonths: number | null; // investment / monthly net cash flow
}

/**
 * @param investment   total capital put in
 * @param totalReturn  total cash returned over the period (including capital recovered)
 * @param months       length of the period in months
 */
export function roi(input: { investment: number; totalReturn: number; months: number }): RoiResult {
  const { investment, totalReturn, months } = input;
  const netGain = totalReturn - investment;
  const roiPct = investment > 0 ? netGain / investment : null;
  let annualized: number | null = null;
  if (roiPct !== null && months > 0 && 1 + roiPct > 0) annualized = Math.pow(1 + roiPct, 12 / months) - 1;
  const monthly = months > 0 ? totalReturn / months : 0;
  return {
    netGain,
    roiPct,
    annualizedRoiPct: annualized,
    paybackMonths: investment > 0 && monthly > 0 ? investment / monthly : null,
  };
}

/* ---------- Cash-flow projection ---------- */

export interface CashFlowInput {
  openingBalance: number;
  monthlyInflow: number;
  monthlyOutflow: number;
  inflowGrowthPct: number; // per month, as fraction (0.02 = +2 %/month)
  outflowGrowthPct: number; // per month, as fraction
  months: number; // 1..60
  oneOffAmount?: number; // optional single in/outflow (negative = outflow)
  oneOffMonth?: number; // 1-based month of the one-off
}

export interface CashFlowMonth {
  month: number; // 1-based
  inflow: number;
  outflow: number;
  net: number;
  closingBalance: number;
}

export interface CashFlowResult {
  rows: CashFlowMonth[];
  totalInflow: number;
  totalOutflow: number;
  closingBalance: number;
  lowestBalance: number;
  firstNegativeMonth: number | null;
}

/**
 * Month m (1-based): inflow_m = inflow × (1 + g_in)^(m−1), outflow_m = outflow × (1 + g_out)^(m−1),
 * balance_m = balance_(m−1) + inflow_m − outflow_m (+ one-off in its month).
 */
export function projectCashFlow(input: CashFlowInput): CashFlowResult {
  const months = Math.max(1, Math.min(60, Math.floor(input.months)));
  const rows: CashFlowMonth[] = [];
  let balance = input.openingBalance;
  let lowest = balance;
  let firstNegative: number | null = balance < 0 ? 0 : null;
  let totalIn = 0;
  let totalOut = 0;
  for (let m = 1; m <= months; m++) {
    let inflow = input.monthlyInflow * Math.pow(1 + input.inflowGrowthPct, m - 1);
    let outflow = input.monthlyOutflow * Math.pow(1 + input.outflowGrowthPct, m - 1);
    if (input.oneOffAmount && input.oneOffMonth === m) {
      if (input.oneOffAmount >= 0) inflow += input.oneOffAmount;
      else outflow += -input.oneOffAmount;
    }
    const net = inflow - outflow;
    balance += net;
    totalIn += inflow;
    totalOut += outflow;
    if (balance < lowest) lowest = balance;
    if (balance < 0 && firstNegative === null) firstNegative = m;
    rows.push({ month: m, inflow, outflow, net, closingBalance: balance });
  }
  return { rows, totalInflow: totalIn, totalOutflow: totalOut, closingBalance: balance, lowestBalance: lowest, firstNegativeMonth: firstNegative };
}

/* ---------- Pricing simulator ---------- */

export interface PricingInput {
  unitCost: number; // variable cost per unit, excl. VAT
  netPrice: number; // selling price per unit, excl. VAT
  vatRatePct: number; // e.g. 0.24 (Greek standard rate — editable, never assumed)
  volume: number; // units per period at netPrice
  fixedCosts: number; // per period
  elasticity: number; // % change in volume per 1 % change in price (usually negative). 0 = volume unchanged.
}

export interface PricePoint {
  priceChangePct: number;
  netPrice: number;
  grossPrice: number; // incl. VAT
  volume: number;
  revenue: number;
  profit: number;
  marginPct: number | null;
}

export interface PricingResult {
  grossPrice: number;
  vatPerUnit: number;
  unitContribution: number;
  marginPct: number | null; // (price − cost) / price
  markupPct: number | null; // (price − cost) / cost
  revenue: number;
  profit: number; // volume × contribution − fixed
  points: PricePoint[];
}

/**
 * Linear elasticity model: volume' = volume × max(0, 1 + elasticity × Δprice%).
 * This is a simple, explicit assumption supplied by the user — not a market forecast.
 */
export function simulatePricing(input: PricingInput, steps: number[] = [-0.2, -0.1, -0.05, 0, 0.05, 0.1, 0.2]): PricingResult {
  const { unitCost, netPrice, vatRatePct, volume, fixedCosts, elasticity } = input;
  const point = (d: number): PricePoint => {
    const p = netPrice * (1 + d);
    const v = Math.max(0, volume * (1 + elasticity * d));
    const revenue = p * v;
    const profit = (p - unitCost) * v - fixedCosts;
    return { priceChangePct: d, netPrice: p, grossPrice: p * (1 + vatRatePct), volume: v, revenue, profit, marginPct: safeDiv(profit, revenue) };
  };
  const contribution = netPrice - unitCost;
  return {
    grossPrice: netPrice * (1 + vatRatePct),
    vatPerUnit: netPrice * vatRatePct,
    unitContribution: contribution,
    marginPct: safeDiv(contribution, netPrice),
    markupPct: safeDiv(contribution, unitCost),
    revenue: netPrice * volume,
    profit: contribution * volume - fixedCosts,
    points: steps.map(point),
  };
}

/* ---------- Scenario analysis ---------- */

export interface ScenarioInput {
  label: string;
  revenue: number;
  variableCostPct: number; // fraction of revenue
  fixedCosts: number;
  probability: number; // fraction; the set is normalised if it doesn't sum to 1
}

export interface ScenarioOutcome {
  label: string;
  revenue: number;
  variableCosts: number;
  fixedCosts: number;
  profit: number;
  marginPct: number | null;
  weight: number; // normalised probability
}

export interface ScenarioResult {
  outcomes: ScenarioOutcome[];
  expectedProfit: number | null; // Σ weight × profit
  probabilitySum: number; // before normalisation, for display
  spread: number; // best − worst profit
}

export function analyseScenarios(scenarios: ScenarioInput[]): ScenarioResult {
  const probSum = scenarios.reduce((s, x) => s + Math.max(0, x.probability), 0);
  const outcomes = scenarios.map((s) => {
    const variableCosts = s.revenue * s.variableCostPct;
    const profit = s.revenue - variableCosts - s.fixedCosts;
    return {
      label: s.label,
      revenue: s.revenue,
      variableCosts,
      fixedCosts: s.fixedCosts,
      profit,
      marginPct: safeDiv(profit, s.revenue),
      weight: probSum > 0 ? Math.max(0, s.probability) / probSum : 0,
    };
  });
  const profits = outcomes.map((o) => o.profit);
  return {
    outcomes,
    expectedProfit: probSum > 0 ? outcomes.reduce((s, o) => s + o.weight * o.profit, 0) : null,
    probabilitySum: probSum,
    spread: profits.length ? Math.max(...profits) - Math.min(...profits) : 0,
  };
}
