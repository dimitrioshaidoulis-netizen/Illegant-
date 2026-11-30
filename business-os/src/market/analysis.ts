/**
 * Market Intelligence analysis — pure functions over the user's own records.
 * Nothing here fetches, estimates or invents market data; it only organises what was recorded.
 * Formulas are documented in docs/MARKET.md and tested in analysis.test.ts.
 */
import { toBase } from '../core/money';
import { daysBetween, normalizeSearch } from '../core/util';
import type { Competitor, MarketInsight, Positioning, ResearchSource } from '../core/types';

export interface Fx {
  baseCurrency: string;
  rates: Record<string, number>;
}

/* ---------------- Price benchmarking ---------------- */

export interface PriceRow {
  competitorId: string;
  competitor: string;
  positioning: Positioning;
  item: string;
  date: string;
  original: number;
  currency: string;
  vatIncluded: boolean;
  /** Price in base currency on the requested VAT basis. */
  value: number;
}

export interface BenchmarkOptions {
  /** Compare prices excluding VAT ('net') or including VAT ('gross'). */
  basis: 'net' | 'gross';
  /** VAT rate used to convert between bases, as a fraction (0.24). User-supplied. */
  vatRate: number;
}

/** Distinct observed item names (case/accent-insensitive), most observed first. */
export function priceItems(competitors: Competitor[]): { item: string; count: number }[] {
  const map = new Map<string, { item: string; count: number }>();
  for (const c of competitors)
    for (const p of c.prices) {
      const key = normalizeSearch(p.item.trim());
      const e = map.get(key);
      if (e) e.count++;
      else map.set(key, { item: p.item.trim(), count: 1 });
    }
  return [...map.values()].sort((a, b) => b.count - a.count || a.item.localeCompare(b.item, 'el'));
}

/**
 * For each competitor, the MOST RECENT observation whose item matches `query`
 * (accent/case-insensitive substring), converted to base currency and to the chosen VAT basis.
 *   net   = price ÷ (1 + VAT)   when the observed price included VAT
 *   gross = price × (1 + VAT)   when the observed price excluded VAT
 * Observations in a currency without a user-entered rate are excluded and counted.
 */
export function latestPrices(competitors: Competitor[], query: string, fx: Fx, opts: BenchmarkOptions): { rows: PriceRow[]; unconverted: number } {
  const q = normalizeSearch(query.trim());
  const rows: PriceRow[] = [];
  let unconverted = 0;
  if (!q) return { rows, unconverted };
  for (const c of competitors) {
    const matches = c.prices.filter((p) => normalizeSearch(p.item).includes(q)).sort((a, b) => b.date.localeCompare(a.date));
    const p = matches[0];
    if (!p) continue;
    const base = toBase(p.price, p.currency, fx.baseCurrency, fx.rates);
    if (base === null) {
      unconverted++;
      continue;
    }
    let value = base;
    if (opts.basis === 'net' && p.vatIncluded) value = base / (1 + opts.vatRate);
    if (opts.basis === 'gross' && !p.vatIncluded) value = base * (1 + opts.vatRate);
    rows.push({ competitorId: c.id, competitor: c.name, positioning: c.positioning, item: p.item, date: p.date, original: p.price, currency: p.currency, vatIncluded: p.vatIncluded, value });
  }
  rows.sort((a, b) => a.value - b.value);
  return { rows, unconverted };
}

export interface PriceStats {
  count: number;
  min: number | null;
  max: number | null;
  mean: number | null;
  median: number | null;
  p25: number | null; // lower quartile
  p75: number | null; // upper quartile
}

/** Linear-interpolation quantile (same method as Excel's QUARTILE.INC / PERCENTILE.INC). */
export function quantile(sorted: number[], q: number): number | null {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function priceStats(values: number[]): PriceStats {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return { count: 0, min: null, max: null, mean: null, median: null, p25: null, p75: null };
  return {
    count: v.length,
    min: v[0],
    max: v[v.length - 1],
    mean: v.reduce((s, x) => s + x, 0) / v.length,
    median: quantile(v, 0.5),
    p25: quantile(v, 0.25),
    p75: quantile(v, 0.75),
  };
}

export interface PricePosition {
  cheaperThanMe: number; // competitors priced strictly below my price
  dearerThanMe: number; // strictly above
  sharePricedBelow: number | null; // cheaperThanMe ÷ count
  vsMedianPct: number | null; // (mine − median) ÷ median
  band: 'below-range' | 'lower' | 'middle' | 'upper' | 'above-range' | null;
}

/**
 * Where my price sits among observed competitor prices.
 * Band: below min · lower quartile · middle 50 % (p25..p75) · upper quartile · above max.
 */
export function pricePosition(myPrice: number, values: number[]): PricePosition {
  const s = priceStats(values);
  if (!s.count) return { cheaperThanMe: 0, dearerThanMe: 0, sharePricedBelow: null, vsMedianPct: null, band: null };
  const cheaper = values.filter((v) => v < myPrice).length;
  const dearer = values.filter((v) => v > myPrice).length;
  let band: PricePosition['band'];
  if (myPrice < s.min!) band = 'below-range';
  else if (myPrice > s.max!) band = 'above-range';
  else if (myPrice < s.p25!) band = 'lower';
  else if (myPrice > s.p75!) band = 'upper';
  else band = 'middle';
  return {
    cheaperThanMe: cheaper,
    dearerThanMe: dearer,
    sharePricedBelow: cheaper / s.count,
    vsMedianPct: s.median ? (myPrice - s.median) / s.median : null,
    band,
  };
}

/* ---------------- Evidence quality ---------------- */

export const STALE_DAYS = 365;

export function isStale(date: string | null | undefined, today: string, days = STALE_DAYS): boolean {
  if (!date) return false;
  return daysBetween(date, today) > days;
}

export interface EvidenceQuality {
  total: number;
  sourced: number; // insights citing ≥ 1 existing source
  sourcedShare: number | null;
  unsourcedIds: string[];
  stale: number; // insights observed more than STALE_DAYS ago
  staleIds: string[];
  citedSources: number; // distinct existing sources cited
  avgReliability: number | null; // mean reliability of distinct cited sources
  unusedSources: number; // sources not cited anywhere (insights or price observations)
}

export function evidenceQuality(insights: MarketInsight[], sources: ResearchSource[], competitors: Competitor[], today: string): EvidenceQuality {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const cited = new Set<string>();
  const unsourced: string[] = [];
  const stale: string[] = [];
  for (const i of insights) {
    const valid = i.sourceIds.filter((id) => byId.has(id));
    valid.forEach((id) => cited.add(id));
    if (!valid.length) unsourced.push(i.id);
    if (isStale(i.observedAt, today)) stale.push(i.id);
  }
  const usedByPrices = new Set<string>();
  for (const c of competitors) for (const p of c.prices) if (p.sourceId && byId.has(p.sourceId)) usedByPrices.add(p.sourceId);
  const rel = [...cited].map((id) => byId.get(id)!.reliability);
  return {
    total: insights.length,
    sourced: insights.length - unsourced.length,
    sourcedShare: insights.length ? (insights.length - unsourced.length) / insights.length : null,
    unsourcedIds: unsourced,
    stale: stale.length,
    staleIds: stale,
    citedSources: cited.size,
    avgReliability: rel.length ? rel.reduce((s, x) => s + x, 0) / rel.length : null,
    unusedSources: sources.filter((s) => !cited.has(s.id) && !usedByPrices.has(s.id)).length,
  };
}

/* ---------------- Competitive landscape ---------------- */

export const POSITIONS: Positioning[] = ['budget', 'mid', 'premium', 'luxury', 'unknown'];

export interface Landscape {
  count: number;
  byPositioning: Record<Positioning, number>;
  avgThreat: number | null;
  highThreat: number; // threat ≥ 4
  withPrices: number;
}

export function landscape(competitors: Competitor[]): Landscape {
  const by = Object.fromEntries(POSITIONS.map((p) => [p, 0])) as Record<Positioning, number>;
  for (const c of competitors) by[c.positioning]++;
  return {
    count: competitors.length,
    byPositioning: by,
    avgThreat: competitors.length ? competitors.reduce((s, c) => s + c.threatLevel, 0) / competitors.length : null,
    highThreat: competitors.filter((c) => c.threatLevel >= 4).length,
    withPrices: competitors.filter((c) => c.prices.length > 0).length,
  };
}
