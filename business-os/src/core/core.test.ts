import 'fake-indexeddb/auto';
import { describe, expect, it, beforeEach } from 'vitest';
import { parseNumber, round, sumMoney, toBase, formatMoney } from './money';
import { parseDate, addDays, daysBetween, matches } from './util';
import { validate } from './schema';
import { parseCsv, toCsv, fromCsv } from './csv';
import { memoryBackend, openIndexedDb } from './db';
import { Store, ValidationError } from './store';
import { buildBackup, encryptBackup, decryptBackup, parseBackup, restore, mergeData, isEncrypted } from './backup';
import { DEFAULT_RATINGS } from '../finance/scoring';
import { COLLECTIONS, type Contact, type Deal } from './types';

describe('money', () => {
  it('parses Greek and international notation', () => {
    expect(parseNumber('1.234,56')).toBe(1234.56);
    expect(parseNumber('1,234.56')).toBe(1234.56);
    expect(parseNumber('12,5')).toBe(12.5);
    expect(parseNumber('12.5')).toBe(12.5);
    expect(parseNumber('12.50')).toBe(12.5);
    expect(parseNumber('3.000')).toBe(3000); // Greek thousands separator
    expect(parseNumber('12.990')).toBe(12990);
    expect(parseNumber('-1.500')).toBe(-1500);
    expect(parseNumber('0.125')).toBe(0.125); // leading zero → decimal
    expect(parseNumber('1234.567')).toBe(1234.567); // 4-digit integer part → decimal
    expect(parseNumber('3,000')).toBe(3); // a lone comma is always the Greek decimal mark
    expect(parseNumber('1.075', { dotDecimal: true })).toBe(1.075); // machine-written / FX rate
    expect(parseNumber('1.234.567', { dotDecimal: true })).toBe(1234567);
    expect(parseNumber('1.234.567')).toBe(1234567);
    expect(parseNumber('€ 99')).toBe(99);
    expect(parseNumber('-3,2')).toBe(-3.2);
    expect(parseNumber('1 000,00')).toBe(1000);
    expect(parseNumber('100 EUR')).toBe(100);
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('1,2,3')).toBe(123);
  });
  it('rounds half away from zero without binary artefacts', () => {
    expect(round(1.005)).toBe(1.01);
    expect(round(2.675)).toBe(2.68);
    expect(round(-1.005)).toBe(-1.01);
    expect(round(1.004999)).toBe(1);
  });
  it('sums in cents', () => {
    expect(sumMoney([0.1, 0.2])).toBe(0.3);
    expect(sumMoney(Array(10).fill(0.1))).toBe(1);
  });
  it('converts only with an explicit rate', () => {
    expect(toBase(100, 'EUR', 'EUR', {})).toBe(100);
    expect(toBase(100, 'USD', 'EUR', { USD: 0.92 })).toBeCloseTo(92, 10);
    expect(toBase(100, 'USD', 'EUR', {})).toBeNull();
  });
  it('formats EUR in Greek style', () => {
    expect(formatMoney(1234.5).replace(/\s/g, ' ')).toBe('1.234,50 €');
    expect(formatMoney(null)).toBe('—');
  });
});

describe('dates & search', () => {
  it('parses ISO and Greek dates, rejects impossible ones', () => {
    expect(parseDate('2026-02-28')).toBe('2026-02-28');
    expect(parseDate('5/3/2026')).toBe('2026-03-05');
    expect(parseDate('05.03.2026')).toBe('2026-03-05');
    expect(parseDate('2026-02-30')).toBeNull();
    expect(parseDate('2026-11-30T10:00:00Z')).toBe('2026-11-30');
  });
  it('date arithmetic', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(daysBetween('2026-11-30', '2026-12-07')).toBe(7);
  });
  it('accent-insensitive Greek search', () => {
    expect(matches('αθηνα', 'Αθήνα')).toBe(true);
    expect(matches('ΠΡΟΜΗΘ', 'προμηθευτής')).toBe(true);
  });
});

describe('schema validation', () => {
  it('requires fields and coerces numbers', () => {
    const r = validate('transactions', { date: '1/2/2026', kind: 'income', amount: '1.250,50' });
    expect(r.ok).toBe(true);
    expect(r.value).toMatchObject({ date: '2026-02-01', amount: 1250.5, currency: 'EUR', contactId: null });
    const bad = validate('transactions', { amount: '-5', kind: 'gift' });
    expect(bad.ok).toBe(false);
    expect(Object.keys(bad.errors).sort()).toEqual(['amount', 'date', 'kind']);
  });
  it('validates nested ratings and lists', () => {
    const r = validate('opportunities', { title: 'X', ratings: { ...DEFAULT_RATINGS, demand: 7 } });
    expect(r.errors['ratings.demand']).toBeTruthy();
    const d = validate('deals', { title: 'D', quantity: 1, purchasePrice: 1, sellingPrice: 2, expenses: [{ label: '', amount: 3 }] });
    expect(d.errors['expenses.0.label']).toBeTruthy();
  });
  it('drops unknown fields (no prototype pollution / junk)', () => {
    const r = validate('priorities', { title: 'A', evil: 1, __proto__: { x: 1 } });
    expect(Object.keys(r.value)).toEqual(['title', 'horizon', 'notes', 'done']);
  });
});

describe('CSV', () => {
  it('parses quotes, embedded newlines, semicolons and BOM', () => {
    const rows = parseCsv('﻿a;b;c\r\n1;"x;y";"line1\nline2"\r\n"say ""hi""";;3\r\n');
    expect(rows).toEqual([['a', 'b', 'c'], ['1', 'x;y', 'line1\nline2'], ['say "hi"', '', '3']]);
  });
  const contact: Contact = { id: 'c1', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z', name: '=HYPERLINK("x")', kind: 'supplier', company: 'Α.Ε., "Δοκιμή"', role: '', email: 'a@b.gr', phone: '+30 210', country: 'Ελλάδα', city: '', website: '', tags: ['ΚΙΝΑ', 'ύφασμα'], notes: 'πολλές\nγραμμές' };
  for (const dialect of ['standard', 'excel-gr'] as const) {
    it(`round-trips a record (${dialect}) and guards formulas`, () => {
      const csv = toCsv('contacts', [contact], dialect);
      expect(csv).toContain("'=HYPERLINK");
      const res = fromCsv<Contact>('contacts', csv);
      expect(res.errors).toEqual([]);
      expect(res.records[0]).toEqual(contact);
    });
  }
  it('round-trips numbers and nested fields in the Greek dialect', () => {
    const deal = validate<Omit<Deal, 'id' | 'createdAt' | 'updatedAt'>>('deals', { title: 'D', quantity: 2.5, purchasePrice: 1234.56, sellingPrice: 2000, expenses: [{ label: 'x', amount: 1.5 }] }).value;
    const full = { ...deal, id: 'd1', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
    const res = fromCsv<Deal>('deals', toCsv('deals', [full], 'excel-gr'));
    expect(res.records[0]).toEqual(full);
  });
  it('standard (comma) CSV keeps 3-decimal values; Greek (;) CSV uses Greek rules', () => {
    const base = { id: 't1', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
    const tx = { ...validate('transactions', { date: '2026-01-01', kind: 'income', amount: 12.125 }).value, ...base };
    expect(fromCsv('transactions', toCsv('transactions', [tx as never], 'standard')).records[0]).toMatchObject({ amount: 12.125 });
    expect(fromCsv('transactions', toCsv('transactions', [tx as never], 'excel-gr')).records[0]).toMatchObject({ amount: 12.125 });
    expect(fromCsv('transactions', 'date;kind;amount\n2026-01-01;income;3.000\n').records[0]).toMatchObject({ amount: 3000 });
    expect(fromCsv('transactions', 'date,kind,amount\n2026-01-01,income,3.000\n').records[0]).toMatchObject({ amount: 3 });
  });
  it('reports bad rows with line numbers and imports good ones', () => {
    const res = fromCsv('transactions', 'date,kind,amount\n2026-01-01,income,10\nbad,income,x\n');
    expect(res.records).toHaveLength(1);
    expect(res.errors[0].line).toBe(3);
    expect(res.records[0].id).toBeUndefined();
  });
});

async function freshStore(kind: 'memory' | 'idb' = 'memory') {
  const s = new Store();
  await s.init(kind === 'memory' ? memoryBackend() : await openIndexedDb(indexedDB, 'test-' + Math.random()));
  return s;
}

describe('store', () => {
  let s: Store;
  beforeEach(async () => {
    s = await freshStore();
  });
  it('create/update/delete with validation and activity log', async () => {
    const p = await s.create('priorities', { title: 'Κλείσιμο προμηθευτή', horizon: 'today', notes: '', done: false });
    expect(s.list('priorities')).toHaveLength(1);
    await expect(s.create('priorities', { title: '', horizon: 'today', notes: '', done: false })).rejects.toBeInstanceOf(ValidationError);
    const u = await s.update('priorities', p.id, { done: true });
    expect(u.done).toBe(true);
    expect(u.createdAt).toBe(p.createdAt);
    await s.remove('priorities', p.id);
    expect(s.list('priorities')).toHaveLength(0);
    expect(s.getActivity().map((a) => a.action)).toEqual(['delete', 'update', 'create']);
  });
  it('cascades contact deletion', async () => {
    const c = await s.create('contacts', validate<Omit<Contact, 'id' | 'createdAt' | 'updatedAt'>>('contacts', { name: 'Π' }).value);
    await s.create('interactions', { contactId: c.id, date: '2026-01-01', channel: 'call', summary: 'x', outcome: '' });
    await s.create('followups', { contactId: c.id, dueDate: '2026-01-05', note: 'x', done: false, doneAt: null });
    const t = await s.create('transactions', { date: '2026-01-01', kind: 'income', amount: 5, currency: 'EUR', category: '', description: '', contactId: c.id, dealId: null, projectId: null });
    await s.remove('contacts', c.id);
    expect(s.list('interactions')).toHaveLength(0);
    expect(s.list('followups')).toHaveLength(0);
    expect(s.get('transactions', t.id)?.contactId).toBeNull();
  });
  it('persists to IndexedDB across instances', async () => {
    const name = 'persist-' + Math.random();
    const a = new Store();
    await a.init(await openIndexedDb(indexedDB, name));
    await a.create('decisions', { title: 'Άνοιγμα αποθήκης;', context: '', options: '', status: 'pending', dueDate: null, expected: '', outcome: '', decidedAt: null, reviewAt: null, review: '', projectId: null, dealId: null });
    await a.updateSettings({ fxRates: { USD: 0.9 } });
    const b = new Store();
    await b.init(await openIndexedDb(indexedDB, name));
    expect(b.list('decisions')[0].title).toBe('Άνοιγμα αποθήκης;');
    expect(b.getSettings().fxRates).toEqual({ USD: 0.9 });
  });
});

describe('backup & restore', () => {
  it('replace restore reproduces the dataset exactly (IndexedDB)', async () => {
    const a = await freshStore('idb');
    await a.create('priorities', { title: 'A', horizon: 'week', notes: 'σημείωση', done: false });
    await a.create('transactions', { date: '2026-03-01', kind: 'income', amount: 99.99, currency: 'EUR', category: 'Πωλήσεις', description: '', contactId: null, dealId: null, projectId: null });
    const json = JSON.parse(JSON.stringify(buildBackup(a)));
    const b = await freshStore('idb');
    await b.create('priorities', { title: 'to be replaced', horizon: 'week', notes: '', done: false });
    const parsed = parseBackup(json);
    expect(parsed.rejected).toEqual([]);
    await restore(b, parsed, 'replace');
    expect(b.list('priorities')).toEqual(a.list('priorities'));
    expect(b.list('transactions')).toEqual(a.list('transactions'));
  });
  it('merge keeps the newer version of each record', () => {
    const cur = { priorities: [{ id: '1', updatedAt: '2026-01-02', title: 'cur' }, { id: '2', updatedAt: '2026-01-01', title: 'cur2' }] } as never;
    const inc = { priorities: [{ id: '1', updatedAt: '2026-01-01', title: 'old' }, { id: '2', updatedAt: '2026-01-05', title: 'new2' }, { id: '3', updatedAt: '2026-01-01', title: 'added' }] } as never;
    const empty = (o: Record<string, unknown>) => ({ ...Object.fromEntries(COLLECTIONS.map((c) => [c, []])), ...o });
    const m = mergeData(empty(cur) as never, empty(inc) as never);
    expect(m.priorities.map((p) => p.title).sort()).toEqual(['added', 'cur', 'new2']);
  });
  it('rejects foreign files and invalid records', () => {
    expect(() => parseBackup({ hello: 1 })).toThrow();
    expect(() => parseBackup({ app: 'business-os', format: 99 })).toThrow();
    const p = parseBackup({ app: 'business-os', format: 1, data: { priorities: [{ id: 'x', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', title: '' }, { title: 'no id' }] } });
    expect(p.counts.priorities).toBe(0);
    expect(p.rejected).toHaveLength(2);
  });
  it('encrypts and decrypts; wrong passphrase fails cleanly', async () => {
    const a = await freshStore();
    await a.create('priorities', { title: 'μυστικό', horizon: 'week', notes: '', done: false });
    const enc = await encryptBackup(buildBackup(a), 'correct horse battery');
    expect(isEncrypted(enc)).toBe(true);
    expect(JSON.stringify(enc)).not.toContain('μυστικό');
    const dec = await decryptBackup(enc, 'correct horse battery');
    expect(parseBackup(dec).counts.priorities).toBe(1);
    await expect(decryptBackup(enc, 'wrong passphrase')).rejects.toThrow('Λάθος κωδικός');
    await expect(encryptBackup(buildBackup(a), 'short')).rejects.toThrow();
  });
});
