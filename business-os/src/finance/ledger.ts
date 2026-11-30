import { sumMoney, toBase } from '../core/money';
import type { Transaction } from '../core/types';

/**
 * Ledger aggregation. Amounts in foreign currencies are converted with the user's own rates;
 * transactions without a rate are EXCLUDED from totals and counted in `unconverted` so the UI
 * can say so explicitly (no silent guesses).
 */

export interface PeriodTotals {
  income: number;
  expense: number;
  net: number;
  marginPct: number | null; // net / income
  count: number;
  unconverted: number; // transactions skipped for lack of an FX rate
}

export interface FxContext {
  baseCurrency: string;
  rates: Record<string, number>;
}

export function inPeriod(date: string, from: string | null, to: string | null): boolean {
  if (from && date < from) return false;
  if (to && date > to) return false;
  return true;
}

export function periodTotals(txs: Transaction[], fx: FxContext, from: string | null = null, to: string | null = null): PeriodTotals {
  const inc: number[] = [];
  const exp: number[] = [];
  let unconverted = 0;
  let count = 0;
  for (const t of txs) {
    if (!inPeriod(t.date, from, to)) continue;
    const v = toBase(t.amount, t.currency, fx.baseCurrency, fx.rates);
    if (v === null) {
      unconverted++;
      continue;
    }
    count++;
    (t.kind === 'income' ? inc : exp).push(v);
  }
  const income = sumMoney(inc);
  const expense = sumMoney(exp);
  const net = sumMoney([income, -expense]);
  return { income, expense, net, marginPct: income !== 0 ? net / income : null, count, unconverted };
}

export interface MonthBucket {
  month: string; // YYYY-MM
  income: number;
  expense: number;
  net: number;
}

/** Last `n` calendar months ending with `endMonth` (YYYY-MM), oldest first, zero-filled. */
export function monthlySeries(txs: Transaction[], fx: FxContext, endMonth: string, n = 6): MonthBucket[] {
  const months: string[] = [];
  let [y, m] = endMonth.split('-').map(Number);
  for (let i = 0; i < n; i++) {
    months.unshift(`${y}-${String(m).padStart(2, '0')}`);
    m--;
    if (m === 0) {
      m = 12;
      y--;
    }
  }
  const map = new Map(months.map((k) => [k, { inc: [] as number[], exp: [] as number[] }]));
  for (const t of txs) {
    const b = map.get(t.date.slice(0, 7));
    if (!b) continue;
    const v = toBase(t.amount, t.currency, fx.baseCurrency, fx.rates);
    if (v === null) continue;
    (t.kind === 'income' ? b.inc : b.exp).push(v);
  }
  return months.map((month) => {
    const b = map.get(month)!;
    const income = sumMoney(b.inc);
    const expense = sumMoney(b.exp);
    return { month, income, expense, net: sumMoney([income, -expense]) };
  });
}

export interface CategoryTotal {
  category: string;
  total: number;
  share: number; // fraction of the kind's total
}

export function categoryBreakdown(txs: Transaction[], fx: FxContext, kind: Transaction['kind'], from: string | null = null, to: string | null = null): CategoryTotal[] {
  const map = new Map<string, number[]>();
  for (const t of txs) {
    if (t.kind !== kind || !inPeriod(t.date, from, to)) continue;
    const v = toBase(t.amount, t.currency, fx.baseCurrency, fx.rates);
    if (v === null) continue;
    const key = t.category.trim() || 'Χωρίς κατηγορία';
    const arr = map.get(key) ?? [];
    arr.push(v);
    map.set(key, arr);
  }
  const rows = [...map.entries()].map(([category, vals]) => ({ category, total: sumMoney(vals) }));
  const grand = sumMoney(rows.map((r) => r.total));
  return rows
    .map((r) => ({ ...r, share: grand ? r.total / grand : 0 }))
    .sort((a, b) => b.total - a.total);
}

/** Average monthly income/expense over the last `n` complete months — a transparent baseline for projections. */
export function trailingAverages(txs: Transaction[], fx: FxContext, currentMonth: string, n = 3): { avgIncome: number; avgExpense: number; months: number } {
  // Exclude the current (incomplete) month: end at the previous one.
  let [y, m] = currentMonth.split('-').map(Number);
  m--;
  if (m === 0) {
    m = 12;
    y--;
  }
  const series = monthlySeries(txs, fx, `${y}-${String(m).padStart(2, '0')}`, n);
  const inc = sumMoney(series.map((s) => s.income)) / n;
  const exp = sumMoney(series.map((s) => s.expense)) / n;
  return { avgIncome: inc, avgExpense: exp, months: n };
}
