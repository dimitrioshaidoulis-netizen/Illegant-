import { describe, expect, it } from 'vitest';
import { analyseScenarios, breakEven, priceForMargin, priceForMarkup, profitAndMargin, projectCashFlow, roi, simulatePricing } from './calc';
import { dealMetrics, dealWarnings } from './deal';
import { opportunityAnnualProfit, opportunityPaybackMonths, opportunityScore, DEFAULT_RATINGS, DEFAULT_WEIGHTS } from './scoring';
import { categoryBreakdown, monthlySeries, periodTotals, trailingAverages } from './ledger';
import type { Transaction } from '../core/types';


describe('profit & margin', () => {
  it('computes profit, margin on price and markup on cost', () => {
    const r = profitAndMargin(1000, 750);
    expect(r.profit).toBe(250);
    expect(r.marginPct).toBeCloseTo(0.25, 10);
    expect(r.markupPct).toBeCloseTo(1 / 3, 10);
  });
  it('returns null ratios instead of Infinity on zero denominators', () => {
    expect(profitAndMargin(0, 100).marginPct).toBeNull();
    expect(profitAndMargin(100, 0).markupPct).toBeNull();
  });
  it('price for target margin vs markup are different things', () => {
    expect(priceForMargin(60, 0.4)).toBeCloseTo(100, 10); // 40 % of price
    expect(priceForMarkup(60, 0.4)).toBeCloseTo(84, 10); // 40 % on cost
    expect(priceForMargin(60, 1)).toBeNull();
  });
});

describe('break-even', () => {
  it('textbook example: fixed 10 000, price 50, variable 30 → 500 units / €25 000', () => {
    const r = breakEven({ fixedCosts: 10_000, unitPrice: 50, unitVariableCost: 30, expectedUnits: 800 });
    expect(r.contributionPerUnit).toBe(20);
    expect(r.contributionMarginPct).toBeCloseTo(0.4, 10);
    expect(r.breakEvenUnits).toBe(500);
    expect(r.breakEvenUnitsRounded).toBe(500);
    expect(r.breakEvenRevenue).toBe(25_000);
    expect(r.safetyMarginPct).toBeCloseTo(0.375, 10);
  });
  it('rounds required units up', () => {
    expect(breakEven({ fixedCosts: 1000, unitPrice: 7, unitVariableCost: 4 }).breakEvenUnitsRounded).toBe(334);
  });
  it('is unreachable when price ≤ variable cost', () => {
    const r = breakEven({ fixedCosts: 1000, unitPrice: 10, unitVariableCost: 10 });
    expect(r.breakEvenUnits).toBeNull();
    expect(r.breakEvenRevenue).toBeNull();
  });
});

describe('ROI', () => {
  it('basic ROI, annualised ROI and payback', () => {
    const r = roi({ investment: 10_000, totalReturn: 12_000, months: 6 });
    expect(r.netGain).toBe(2000);
    expect(r.roiPct).toBeCloseTo(0.2, 10);
    expect(r.annualizedRoiPct).toBeCloseTo(0.44, 10); // 1.2^2 − 1
    expect(r.paybackMonths).toBeCloseTo(5, 10); // 10 000 / (12 000/6)
  });
  it('handles total loss without NaN', () => {
    const r = roi({ investment: 1000, totalReturn: 0, months: 12 });
    expect(r.roiPct).toBe(-1);
    expect(r.annualizedRoiPct).toBeNull();
    expect(r.paybackMonths).toBeNull();
  });
  it('null ROI on zero investment', () => {
    expect(roi({ investment: 0, totalReturn: 100, months: 1 }).roiPct).toBeNull();
  });
});

describe('cash-flow projection', () => {
  it('flat projection', () => {
    const r = projectCashFlow({ openingBalance: 1000, monthlyInflow: 500, monthlyOutflow: 700, inflowGrowthPct: 0, outflowGrowthPct: 0, months: 6 });
    expect(r.rows).toHaveLength(6);
    expect(r.rows[0].closingBalance).toBe(800);
    expect(r.closingBalance).toBe(-200);
    expect(r.firstNegativeMonth).toBe(6);
    expect(r.lowestBalance).toBe(-200);
    expect(r.totalInflow).toBe(3000);
  });
  it('compounds growth from month 2 and applies one-offs', () => {
    const r = projectCashFlow({ openingBalance: 0, monthlyInflow: 100, monthlyOutflow: 0, inflowGrowthPct: 0.1, outflowGrowthPct: 0, months: 3, oneOffAmount: -50, oneOffMonth: 2 });
    [100, 110, 121].forEach((v, i) => expect(r.rows[i].inflow).toBeCloseTo(v, 9));
    expect(r.rows[1].outflow).toBe(50);
    expect(r.closingBalance).toBeCloseTo(100 + 110 + 121 - 50, 8);
  });
  it('clamps months to 1..60', () => {
    expect(projectCashFlow({ openingBalance: 0, monthlyInflow: 0, monthlyOutflow: 0, inflowGrowthPct: 0, outflowGrowthPct: 0, months: 500 }).rows).toHaveLength(60);
  });
});

describe('pricing simulator', () => {
  it('VAT, margin, markup and profit at the base price', () => {
    const r = simulatePricing({ unitCost: 6, netPrice: 10, vatRatePct: 0.24, volume: 1000, fixedCosts: 2000, elasticity: 0 });
    expect(r.grossPrice).toBeCloseTo(12.4, 10);
    expect(r.vatPerUnit).toBeCloseTo(2.4, 10);
    expect(r.marginPct).toBeCloseTo(0.4, 10);
    expect(r.markupPct).toBeCloseTo(2 / 3, 10);
    expect(r.profit).toBe(2000);
  });
  it('linear elasticity: +10 % price with elasticity −1.5 → −15 % volume', () => {
    const r = simulatePricing({ unitCost: 6, netPrice: 10, vatRatePct: 0, volume: 1000, fixedCosts: 0, elasticity: -1.5 }, [0.1]);
    expect(r.points[0].volume).toBeCloseTo(850, 10);
    expect(r.points[0].profit).toBeCloseTo((11 - 6) * 850, 10);
  });
  it('volume never goes negative', () => {
    const r = simulatePricing({ unitCost: 1, netPrice: 2, vatRatePct: 0, volume: 10, fixedCosts: 0, elasticity: -20 }, [0.2]);
    expect(r.points[0].volume).toBe(0);
  });
});

describe('scenario analysis', () => {
  it('expected value with normalised probabilities', () => {
    const r = analyseScenarios([
      { label: 'Α', revenue: 100_000, variableCostPct: 0.6, fixedCosts: 20_000, probability: 0.25 },
      { label: 'Β', revenue: 80_000, variableCostPct: 0.6, fixedCosts: 20_000, probability: 0.5 },
      { label: 'Γ', revenue: 50_000, variableCostPct: 0.6, fixedCosts: 20_000, probability: 0.25 },
    ]);
    expect(r.outcomes.map((o) => o.profit)).toEqual([20_000, 12_000, 0]);
    expect(r.expectedProfit).toBeCloseTo(11_000, 8);
    expect(r.spread).toBe(20_000);
  });
  it('normalises when probabilities do not sum to 1', () => {
    const r = analyseScenarios([
      { label: 'Α', revenue: 10, variableCostPct: 0, fixedCosts: 0, probability: 2 },
      { label: 'Β', revenue: 20, variableCostPct: 0, fixedCosts: 0, probability: 2 },
    ]);
    expect(r.probabilitySum).toBe(4);
    expect(r.expectedProfit).toBe(15);
  });
  it('no expected value when all probabilities are zero', () => {
    expect(analyseScenarios([{ label: 'Α', revenue: 1, variableCostPct: 0, fixedCosts: 0, probability: 0 }]).expectedProfit).toBeNull();
  });
});

describe('deal metrics', () => {
  const base = { quantity: 100, purchasePrice: 8, sellingPrice: 12, transportCost: 150, expenses: [{ label: 'Τελωνείο', amount: 50 }], commissionType: 'percent' as const, commissionValue: 5 };
  it('percent commission', () => {
    const m = dealMetrics(base);
    expect(m.revenue).toBe(1200);
    expect(m.purchaseCost).toBe(800);
    expect(m.commission).toBe(60);
    expect(m.capitalOutlay).toBe(1000);
    expect(m.totalCosts).toBe(1060);
    expect(m.netProfit).toBe(140);
    expect(m.marginPct).toBeCloseTo(140 / 1200, 10);
    expect(m.roiPct).toBeCloseTo(0.14, 10);
    expect(m.profitPerUnit).toBeCloseTo(1.4, 10);
    // break-even: 1000 / (100 × 0.95) = 10.526…; check that profit at that price is 0
    expect(m.breakEvenSellingPrice).toBeCloseTo(1000 / 95, 10);
    expect(dealMetrics({ ...base, sellingPrice: m.breakEvenSellingPrice! }).netProfit).toBeCloseTo(0, 8);
  });
  it('fixed commission', () => {
    const m = dealMetrics({ ...base, commissionType: 'fixed', commissionValue: 100 });
    expect(m.commission).toBe(100);
    expect(m.netProfit).toBe(100);
    expect(m.breakEvenSellingPrice).toBeCloseTo(11, 10);
  });
  it('zero quantity is safe', () => {
    const m = dealMetrics({ ...base, quantity: 0 });
    expect(m.revenue).toBe(0);
    expect(m.marginPct).toBeNull();
    expect(m.profitPerUnit).toBeNull();
    expect(m.breakEvenSellingPrice).toBeNull();
  });
  it('warns on loss and high risk', () => {
    const w = dealWarnings({ ...base, sellingPrice: 9, riskLevel: 5 });
    expect(w.some((x) => x.includes('ζημιογόνος'))).toBe(true);
    expect(w.some((x) => x.includes('κίνδυνος'))).toBe(true);
  });
});

describe('opportunity scoring', () => {
  it('all 3s = 50, all 5s = 100, all 1s = 0', () => {
    expect(opportunityScore(DEFAULT_RATINGS)).toBe(50);
    const all = (n: 1 | 5) => Object.fromEntries(Object.keys(DEFAULT_RATINGS).map((k) => [k, n])) as unknown as typeof DEFAULT_RATINGS;
    expect(opportunityScore(all(5))).toBe(100);
    expect(opportunityScore(all(1))).toBe(0);
  });
  it('respects weights', () => {
    const r = { ...DEFAULT_RATINGS, demand: 5 as const };
    const onlyDemand = Object.fromEntries(Object.keys(DEFAULT_WEIGHTS).map((k) => [k, k === 'demand' ? 1 : 0])) as typeof DEFAULT_WEIGHTS;
    expect(opportunityScore(r, onlyDemand)).toBe(100);
    const zero = Object.fromEntries(Object.keys(DEFAULT_WEIGHTS).map((k) => [k, 0])) as typeof DEFAULT_WEIGHTS;
    expect(opportunityScore(r, zero)).toBeNull();
  });
  it('annual profit and payback from user estimates', () => {
    const o = { capitalRequired: 12_000, expectedMonthlyRevenue: 5000, expectedMarginPct: 20 };
    expect(opportunityAnnualProfit(o)).toBe(12_000);
    expect(opportunityPaybackMonths(o)).toBe(12);
    expect(opportunityPaybackMonths({ ...o, expectedMarginPct: null })).toBeNull();
  });
});

describe('ledger', () => {
  const tx = (date: string, kind: 'income' | 'expense', amount: number, currency = 'EUR', category = ''): Transaction => ({
    id: date + amount + kind, createdAt: '', updatedAt: '', date, kind, amount, currency, category, description: '', contactId: null, dealId: null, projectId: null,
  });
  const fx = { baseCurrency: 'EUR', rates: { USD: 0.9 } };
  const txs = [tx('2026-10-05', 'income', 1000.1), tx('2026-10-06', 'income', 0.2), tx('2026-10-20', 'expense', 400, 'EUR', 'Ενοίκιο'), tx('2026-11-01', 'income', 100, 'USD'), tx('2026-11-02', 'expense', 50, 'GBP'), tx('2026-11-03', 'expense', 100, 'EUR', 'Ενοίκιο')];

  it('totals with exact cents and FX, reporting unconverted rows', () => {
    const r = periodTotals(txs, fx);
    expect(r.income).toBe(1090.3); // 1000.10 + 0.20 + 90.00
    expect(r.expense).toBe(500);
    expect(r.net).toBe(590.3);
    expect(r.unconverted).toBe(1);
    expect(r.count).toBe(5);
  });
  it('filters by period (inclusive)', () => {
    expect(periodTotals(txs, fx, '2026-11-01', '2026-11-30').income).toBe(90);
  });
  it('monthly series is zero-filled and crosses year boundaries', () => {
    const s = monthlySeries(txs, fx, '2027-01', 4);
    expect(s.map((x) => x.month)).toEqual(['2026-10', '2026-11', '2026-12', '2027-01']);
    expect(s[0].net).toBe(600.3);
    expect(s[2].income).toBe(0);
  });
  it('category breakdown with shares', () => {
    const c = categoryBreakdown(txs, fx, 'expense');
    expect(c[0]).toEqual({ category: 'Ενοίκιο', total: 500, share: 1 });
  });
  it('trailing averages exclude the current month', () => {
    const a = trailingAverages(txs, fx, '2026-11', 1);
    expect(a.avgIncome).toBe(1000.3);
    expect(a.avgExpense).toBe(400);
  });
});
