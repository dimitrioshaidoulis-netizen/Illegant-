/** Small shared helpers: ids, dates. */

export function uuid(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  // Fallback for non-secure contexts (e.g. http:// on a LAN): RFC 4122 v4 from getRandomValues.
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const nowIso = (): string => new Date().toISOString();

/** Local calendar date as YYYY-MM-DD (not UTC — avoids "yesterday" after midnight in Athens). */
export function todayIso(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return todayIso(dt);
}

export function isIsoDate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

/** Accepts YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (Greek convention) or a full ISO timestamp. */
export function parseDate(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const s = input.trim();
  if (isIsoDate(s)) return s;
  const iso = /^(\d{4}-\d{2}-\d{2})T/.exec(s);
  if (iso && isIsoDate(iso[1])) return iso[1];
  const gr = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (gr) {
    const out = `${gr[3]}-${gr[2].padStart(2, '0')}-${gr[1].padStart(2, '0')}`;
    return isIsoDate(out) ? out : null;
  }
  return null;
}

const dateFmt = new Intl.DateTimeFormat('el-GR', { day: 'numeric', month: 'short', year: 'numeric' });
const dateFmtShort = new Intl.DateTimeFormat('el-GR', { day: 'numeric', month: 'short' });
const monthFmt = new Intl.DateTimeFormat('el-GR', { month: 'short' });
const dateTimeFmt = new Intl.DateTimeFormat('el-GR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function formatDate(iso: string | null | undefined, opts: { short?: boolean } = {}): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '—';
  const dt = new Date(y, m - 1, d);
  return opts.short && y === new Date().getFullYear() ? dateFmtShort.format(dt) : dateFmt.format(dt);
}

export function formatMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return monthFmt.format(new Date(y, m - 1, 1));
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : dateTimeFmt.format(d);
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  const [y1, m1, d1] = from.split('-').map(Number);
  const [y2, m2, d2] = to.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

export function relativeDay(iso: string, today = todayIso()): string {
  const n = daysBetween(today, iso);
  if (n === 0) return 'Σήμερα';
  if (n === 1) return 'Αύριο';
  if (n === -1) return 'Χθες';
  if (n < 0) return `πριν ${-n} ημ.`;
  if (n < 7) return `σε ${n} ημ.`;
  return formatDate(iso, { short: true });
}

export function normalizeSearch(s: string): string {
  // Strip Greek tonos/diacritics so "Αθηνα" matches "Αθήνα".
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function matches(query: string, ...fields: (string | null | undefined)[]): boolean {
  const q = normalizeSearch(query.trim());
  if (!q) return true;
  return fields.some((f) => f && normalizeSearch(f).includes(q));
}
