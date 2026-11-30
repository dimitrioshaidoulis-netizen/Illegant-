import { describe, expect, it } from 'vitest';
import { evidenceQuality, isStale, landscape, latestPrices, priceItems, pricePosition, priceStats, quantile } from './analysis';
import { normalizeUrl, validate } from '../core/schema';
import { fromCsv, toCsv } from '../core/csv';
import { countReferrers, planDelete } from '../core/references';
import { memoryBackend } from '../core/db';
import { Store } from '../core/store';
import { parseBackup } from '../core/backup';
import { COLLECTIONS, type Competitor, type MarketInsight, type PriceObservation, type ResearchSource } from '../core/types';

const T = '2026-01-01T00:00:00.000Z';
const obs = (item: string, price: number, date: string, extra: Partial<PriceObservation> = {}): PriceObservation => ({ item, price, currency: 'EUR', date, vatIncluded: false, sourceId: null, note: '', ...extra });
const comp = (id: string, prices: PriceObservation[], extra: Partial<Competitor> = {}): Competitor => ({
  id, createdAt: T, updatedAt: T, name: id.toUpperCase(), industryId: null, website: '', country: '', city: '', positioning: 'mid', channels: [], offering: '', strengths: '', weaknesses: '', threatLevel: 3, prices, opportunityIds: [], notes: '', tags: [], ...extra,
});
const src = (id: string, reliability: 1 | 2 | 3 | 4 | 5): ResearchSource => ({ id, createdAt: T, updatedAt: T, title: id, kind: 'report', url: '', publisher: '', publishedAt: null, accessedAt: null, reliability, notes: '' });
const ins = (id: string, sourceIds: string[], observedAt = '2026-06-01'): MarketInsight => ({
  id, createdAt: T, updatedAt: T, kind: 'insight', title: id, detail: '', industryId: null, direction: 'na', confidence: 'medium', impact: 3, observedAt, sourceIds, competitorIds: [], opportunityIds: [], tags: [],
});
const fx = { baseCurrency: 'EUR', rates: { USD: 0.9 } };

describe('price benchmarking', () => {
  const comps = [
    comp('a', [obs('Ελαιόλαδο 1L', 9, '2026-01-10'), obs('ελαιολαδο 1l', 10, '2026-03-01')]),
    comp('b', [obs('Ελαιόλαδο 1L', 12.4, '2026-02-01', { vatIncluded: true })]),
    comp('c', [obs('Olive oil 1L', 10, '2026-02-01', { currency: 'USD' })]),
    comp('d', [obs('Ελαιόλαδο 1L', 8, '2026-02-01', { currency: 'GBP' })]),
    comp('e', [obs('Μέλι', 5, '2026-02-01')]),
  ];
  it('lists distinct items accent/case-insensitively', () => {
    expect(priceItems(comps)[0]).toEqual({ item: 'Ελαιόλαδο 1L', count: 4 });
  });
  it('uses the latest matching observation, converts FX, normalises VAT, counts unconverted', () => {
    const r = latestPrices(comps, 'ελαιολαδο', fx, { basis: 'net', vatRate: 0.24 });
    expect(r.unconverted).toBe(1); // GBP without a rate
    expect(r.rows.map((x) => [x.competitorId, +x.value.toFixed(6)])).toEqual([['a', 10], ['b', 10]]);
    const g = latestPrices(comps, 'olive', fx, { basis: 'gross', vatRate: 0.24 });
    expect(g.rows[0].value).toBeCloseTo(10 * 0.9 * 1.24, 10);
  });
  it('empty query returns nothing', () => {
    expect(latestPrices(comps, '  ', fx, { basis: 'net', vatRate: 0.24 }).rows).toEqual([]);
  });
  it('quantiles match Excel PERCENTILE.INC', () => {
    expect(quantile([1, 2, 3, 4], 0.25)).toBe(1.75);
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([7], 0.75)).toBe(7);
  });
  it('stats', () => {
    expect(priceStats([10, 8, 12, 14])).toEqual({ count: 4, min: 8, max: 14, mean: 11, median: 11, p25: 9.5, p75: 12.5 });
    expect(priceStats([]).median).toBeNull();
  });
  it('my price position', () => {
    const v = [8, 10, 12, 14];
    expect(pricePosition(11, v)).toEqual({ cheaperThanMe: 2, dearerThanMe: 2, sharePricedBelow: 0.5, vsMedianPct: 0, band: 'middle' });
    expect(pricePosition(7, v).band).toBe('below-range');
    expect(pricePosition(15, v).band).toBe('above-range');
    expect(pricePosition(9, v).band).toBe('lower');
    expect(pricePosition(13.5, v).band).toBe('upper');
    expect(pricePosition(13.2, v).vsMedianPct).toBeCloseTo(0.2, 10);
    expect(pricePosition(5, []).band).toBeNull();
  });
});

describe('evidence quality', () => {
  it('counts sourced, stale, reliability and unused sources', () => {
    const sources = [src('s1', 5), src('s2', 2), src('s3', 4), src('s4', 1)];
    const insights = [ins('i1', ['s1', 's2']), ins('i2', ['gone']), ins('i3', ['s1'], '2024-01-01')];
    const comps = [comp('a', [obs('x', 1, '2026-01-01', { sourceId: 's3' })])];
    const q = evidenceQuality(insights, sources, comps, '2026-11-30');
    expect(q.sourced).toBe(2);
    expect(q.unsourcedIds).toEqual(['i2']);
    expect(q.sourcedShare).toBeCloseTo(2 / 3, 10);
    expect(q.staleIds).toEqual(['i3']);
    expect(q.citedSources).toBe(2);
    expect(q.avgReliability).toBe(3.5);
    expect(q.unusedSources).toBe(1); // s4 (s3 is used by a price observation)
  });
  it('staleness threshold is > 365 days', () => {
    expect(isStale('2025-11-30', '2026-11-30')).toBe(false);
    expect(isStale('2025-11-29', '2026-11-30')).toBe(true);
    expect(isStale(null, '2026-11-30')).toBe(false);
  });
  it('landscape summary', () => {
    const l = landscape([comp('a', [], { positioning: 'budget', threatLevel: 5 }), comp('b', [obs('x', 1, '2026-01-01')], { threatLevel: 1 })]);
    expect(l.byPositioning.budget).toBe(1);
    expect(l.byPositioning.mid).toBe(1);
    expect(l.avgThreat).toBe(3);
    expect(l.highThreat).toBe(1);
    expect(l.withPrices).toBe(1);
  });
});

describe('url & reflist fields', () => {
  it('accepts http(s) and bare domains, rejects scripts', () => {
    expect(normalizeUrl('example.gr/report?id=1')).toBe('https://example.gr/report?id=1');
    expect(normalizeUrl('http://elstat.gr')).toBe('http://elstat.gr/');
    expect(normalizeUrl('')).toBe('');
    expect(normalizeUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeUrl('data:text/html,x')).toBeNull();
    expect(normalizeUrl('not a url')).toBeNull();
    expect(validate('sources', { title: 'x', url: 'javascript:alert(1)' }).errors.url).toBeTruthy();
  });
  it('reflist dedupes and round-trips through CSV', () => {
    const v = validate<Omit<MarketInsight, 'id' | 'createdAt' | 'updatedAt'>>('insights', { title: 'T', observedAt: '2026-01-01', sourceIds: 'a; b; a', kind: 'trend', direction: 'rising' });
    expect(v.ok).toBe(true);
    expect(v.value.sourceIds).toEqual(['a', 'b']);
    const full = { ...v.value, id: 'i1', createdAt: T, updatedAt: T };
    expect(fromCsv('insights', toCsv('insights', [full], 'excel-gr')).records[0]).toEqual(full);
  });
  it('competitor price list round-trips through CSV', () => {
    const v = validate<Omit<Competitor, 'id' | 'createdAt' | 'updatedAt'>>('competitors', { name: 'Χ', prices: [{ item: 'Α', price: '12,5', date: '1/2/2026', vatIncluded: true }] });
    expect(v.ok).toBe(true);
    expect(v.value.prices[0]).toEqual({ item: 'Α', price: 12.5, currency: 'EUR', date: '2026-02-01', vatIncluded: true, sourceId: null, note: '' });
    const full = { ...v.value, id: 'c1', createdAt: T, updatedAt: T };
    expect(fromCsv('competitors', toCsv('competitors', [full])).records[0]).toEqual(full);
  });
});

describe('referential integrity', () => {
  const empty = () => Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as never as Parameters<typeof planDelete>[0];
  it('removing a source strips it from insights and nulls it in price observations', () => {
    const d = empty();
    d.sources = [src('s1', 3)];
    d.insights = [ins('i1', ['s1', 's2'])];
    d.competitors = [comp('c1', [obs('x', 1, '2026-01-01', { sourceId: 's1' }), obs('y', 2, '2026-01-01')])];
    expect(countReferrers(d, 'sources', 's1')).toBe(2);
    const p = planDelete(d, 'sources', 's1', 'NOW');
    expect(p.deletes).toEqual({ sources: ['s1'] });
    expect((p.updates.insights![0] as unknown as MarketInsight).sourceIds).toEqual(['s2']);
    expect((p.updates.competitors![0] as unknown as Competitor).prices.map((x) => x.sourceId)).toEqual([null, null]);
    expect(p.updates.insights![0].updatedAt).toBe('NOW');
  });
  it('contact with deal as both supplier and buyer is cleared in one update', () => {
    const d = empty();
    d.deals = [{ id: 'd1', supplierId: 'k', buyerId: 'k' } as never];
    d.interactions = [{ id: 'i1', contactId: 'k' } as never];
    const p = planDelete(d, 'contacts', 'k', 'NOW');
    expect(p.deletes).toEqual({ contacts: ['k'], interactions: ['i1'] });
    expect(p.updates.deals).toHaveLength(1);
    expect(p.updates.deals![0]).toMatchObject({ supplierId: null, buyerId: null });
  });
  it('store applies the plan: deleting an opportunity unlinks competitors and insights', async () => {
    const s = new Store();
    await s.init(memoryBackend());
    const o = await s.create('opportunities', validate('opportunities', { title: 'O' }).value as never);
    const c = await s.create('competitors', validate('competitors', { name: 'C', opportunityIds: [o.id] }).value as never);
    const i = await s.create('insights', validate('insights', { title: 'I', observedAt: '2026-01-01', opportunityIds: [o.id], competitorIds: [c.id] }).value as never);
    await s.remove('opportunities', o.id);
    expect(s.get('competitors', c.id)!.opportunityIds).toEqual([]);
    expect(s.get('insights', i.id)!.opportunityIds).toEqual([]);
    await s.remove('competitors', c.id);
    expect(s.get('insights', i.id)!.competitorIds).toEqual([]);
  });
});

describe('backup compatibility', () => {
  it('format-1 backups (before Market Intelligence) still restore', () => {
    const p = parseBackup({ app: 'business-os', format: 1, data: { priorities: [{ id: 'p', createdAt: T, updatedAt: T, title: 'A' }], opportunities: [{ id: 'o', createdAt: T, updatedAt: T, title: 'Old opp' }] } });
    expect(p.counts.priorities).toBe(1);
    expect(p.counts.competitors).toBe(0);
    expect(p.backup.data.opportunities[0].industryId).toBeNull();
  });
});
