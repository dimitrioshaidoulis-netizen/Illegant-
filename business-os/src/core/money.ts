/**
 * Number & money helpers (Greek locale, EUR default).
 */

export const LOCALE = 'el-GR';
export const DEFAULT_CURRENCY = 'EUR';

/** Currencies offered in pickers. Any valid ISO-4217 code can still be imported. */
export const CURRENCIES = [
  'EUR', 'USD', 'GBP', 'CHF', 'BGN', 'RON', 'PLN', 'CZK', 'HUF', 'SEK', 'NOK', 'DKK',
  'TRY', 'CNY', 'JPY', 'AED', 'SAR', 'CAD', 'AUD', 'INR',
] as const;

export function isCurrencyCode(code: unknown): code is string {
  return typeof code === 'string' && /^[A-Z]{3}$/.test(code);
}

/** Round half away from zero to `dp` decimals, avoiding binary artefacts like 1.005 → 1.00. */
export function round(value: number, dp = 2): number {
  if (!Number.isFinite(value)) return value;
  const factor = 10 ** dp;
  const shifted = Math.abs(value) * factor;
  // Nudge by a relative epsilon so 1.005*100 = 100.49999999999999 rounds to 101.
  const r = Math.round(shifted * (1 + Number.EPSILON * 4)) / factor;
  return value < 0 ? -r : r;
}

/** Sum with cent-level precision (integer arithmetic on minor units). */
export function sumMoney(values: number[]): number {
  let cents = 0;
  for (const v of values) cents += Math.round(round(v, 2) * 100);
  return cents / 100;
}

const fmtCache = new Map<string, Intl.NumberFormat>();
function nf(key: string, opts: Intl.NumberFormatOptions): Intl.NumberFormat {
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(LOCALE, opts);
    fmtCache.set(key, f);
  }
  return f;
}

export function formatMoney(value: number | null | undefined, currency = DEFAULT_CURRENCY, opts: { compact?: boolean; sign?: boolean } = {}): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const key = `m:${currency}:${opts.compact ? 'c' : ''}:${opts.sign ? 's' : ''}`;
  try {
    return nf(key, {
      style: 'currency',
      currency,
      notation: opts.compact ? 'compact' : 'standard',
      maximumFractionDigits: opts.compact ? 1 : 2,
      minimumFractionDigits: opts.compact ? 0 : 2,
      signDisplay: opts.sign ? 'exceptZero' : 'auto',
    }).format(value);
  } catch {
    return `${formatNumber(value, 2)} ${currency}`;
  }
}

export function formatNumber(value: number | null | undefined, dp = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return nf(`n:${dp}`, { maximumFractionDigits: dp, minimumFractionDigits: 0 }).format(value);
}

/** Formats a ratio (0.25) as "25,0 %". */
export function formatPercent(ratio: number | null | undefined, dp = 1): string {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) return '—';
  return nf(`p:${dp}`, { style: 'percent', maximumFractionDigits: dp, minimumFractionDigits: dp }).format(ratio);
}

/**
 * Parses user-typed numbers in Greek or international notation.
 *   "1.234,56" → 1234.56   "1,234.56" → 1234.56   "12,5" → 12.5   "12.5" → 12.5
 *   "1.234.567" → 1234567  "€ 99" → 99            "-3,2" → -3.2
 * Dots without a comma:
 *   - several dots ("1.234.567") are thousands separators;
 *   - a single dot followed by EXACTLY three digits with a non-zero integer part ("3.000",
 *     "12.990") is a thousands separator — the Greek convention this app is used in;
 *   - any other single dot ("12.5", "12.50", "0.125") is a decimal point.
 * With { dotDecimal: true } a single dot is always a decimal point (for machine-written numbers).
 * Returns null for empty / invalid input.
 */
export interface ParseOptions {
  /** Treat a single dot as a decimal point always (machine-written numbers: standard CSV, FX rates). */
  dotDecimal?: boolean;
}

export function parseNumber(input: unknown, opts: ParseOptions = {}): number | null {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  if (typeof input !== 'string') return null;
  let s = input.trim().replace(/[\s  €$£%]/g, '').replace(/[A-Za-z]{3}$/, '');
  if (s === '' || s === '-' || s === '+') return null;
  s = s.replace(/^\+/, '').replace(/−/g, '-');
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (lastComma >= 0) {
    const commas = s.split(',').length - 1;
    s = commas > 1 ? s.replace(/,/g, '') : s.replace(',', '.');
  } else if (lastDot >= 0) {
    const dots = s.split('.').length - 1;
    if (dots > 1 || (!opts.dotDecimal && /^-?[1-9]\d{0,2}\.\d{3}$/.test(s))) s = s.replace(/\./g, '');
  }
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Converts an amount to the base currency using user-entered rates. Returns null if no rate exists. */
export function toBase(amount: number, currency: string, baseCurrency: string, rates: Record<string, number>): number | null {
  if (currency === baseCurrency) return amount;
  const rate = rates[currency];
  if (!rate || !Number.isFinite(rate) || rate <= 0) return null;
  return amount * rate;
}
