/**
 * CSV import/export, schema-driven.
 * - RFC 4180 quoting; UTF-8 with BOM so Excel shows Greek correctly.
 * - Two dialects: "standard" (comma, dot decimals) and "excel-gr" (semicolon, comma decimals),
 *   matching what Greek-locale Excel expects when double-clicking a .csv.
 * - Import auto-detects the delimiter and accepts both decimal styles.
 * - Formula-injection guard: text cells starting with = + - @ are prefixed with ' on export
 *   (and the guard is removed again on import).
 */
import { SCHEMAS, validate, validBase, type FieldSpec } from './schema';
import type { BaseEntity, CollectionName } from './types';

export type CsvDialect = 'standard' | 'excel-gr';

const BASE_COLS = ['id', 'createdAt', 'updatedAt'];

export function columnsFor(collection: CollectionName): string[] {
  const cols = [...BASE_COLS];
  for (const [k, spec] of Object.entries(SCHEMAS[collection])) {
    if (spec.type === 'object') for (const sub of Object.keys(spec.fields)) cols.push(`${k}.${sub}`);
    else cols.push(k);
  }
  return cols;
}

function guardText(s: string): string {
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

function unguard(s: string): string {
  return /^'[=+\-@\t\r]/.test(s) ? s.slice(1) : s;
}

function cellFor(spec: FieldSpec | undefined, value: unknown, dialect: CsvDialect): string {
  if (value === null || value === undefined) return '';
  if (!spec) return guardText(String(value));
  switch (spec.type) {
    case 'number':
    case 'rating': {
      const s = String(value);
      return dialect === 'excel-gr' ? s.replace('.', ',') : s;
    }
    case 'bool':
      return value ? 'true' : 'false';
    case 'tags':
    case 'reflist':
      return guardText((value as string[]).join('; '));
    case 'list':
    case 'numrecord':
      return JSON.stringify(value);
    default:
      return guardText(String(value));
  }
}

function quote(cell: string, delim: string): string {
  return /["\r\n]/.test(cell) || cell.includes(delim) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

export function toCsv<T extends BaseEntity>(collection: CollectionName, rows: T[], dialect: CsvDialect = 'standard'): string {
  const delim = dialect === 'excel-gr' ? ';' : ',';
  const schema = SCHEMAS[collection];
  const cols = columnsFor(collection);
  const lines = [cols.join(delim)];
  for (const row of rows) {
    const r = row as unknown as Record<string, unknown>;
    const cells = cols.map((c) => {
      const [k, sub] = c.split('.');
      const spec = schema[k];
      if (sub && spec?.type === 'object') return cellFor(spec.fields[sub], (r[k] as Record<string, unknown> | undefined)?.[sub], dialect);
      return cellFor(spec, r[k], dialect);
    });
    lines.push(cells.map((c) => quote(c, delim)).join(delim));
  }
  return '﻿' + lines.join('\r\n') + '\r\n';
}

/** Delimiter of the header line: ',' / ';' / tab (outside quotes). */
export function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const counts = { ',': 0, ';': 0, '\t': 0 } as Record<string, number>;
  let inQ = false;
  for (const ch of firstLine) {
    if (ch === '"') inQ = !inQ;
    else if (!inQ && ch in counts) counts[ch]++;
  }
  const [best, bestCount] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return bestCount > 0 ? best : ',';
}

/** RFC 4180 parser. Detects ',' / ';' / tab from the header line. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const delim = detectDelimiter(src);

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === delim) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export interface CsvImportResult<T> {
  records: (Partial<BaseEntity> & T)[];
  errors: { line: number; messages: string[] }[];
  unknownColumns: string[];
}

/**
 * Converts CSV text into validated records. Rows with errors are reported and skipped.
 * id/createdAt/updatedAt are kept only if all three are valid (so an export re-imports as an update);
 * otherwise the store assigns new ones.
 */
export function fromCsv<T>(collection: CollectionName, text: string): CsvImportResult<T> {
  const rows = parseCsv(text);
  if (rows.length === 0) return { records: [], errors: [{ line: 1, messages: ['Το αρχείο είναι κενό.'] }], unknownColumns: [] };
  const header = rows[0].map((h) => h.trim());
  const known = new Set(columnsFor(collection));
  // Comma- or tab-separated files write decimals with a dot (12.125 is twelve point one two five);
  // only semicolon files (Greek Excel) use the Greek conventions.
  const dotDecimal = detectDelimiter(text) !== ';';
  const unknownColumns = header.filter((h) => !known.has(h));
  const records: (Partial<BaseEntity> & T)[] = [];
  const errors: { line: number; messages: string[] }[] = [];

  rows.slice(1).forEach((cells, idx) => {
    const obj: Record<string, unknown> = {};
    header.forEach((h, i) => {
      if (!known.has(h)) return;
      const raw = unguard(cells[i] ?? '');
      const [k, sub] = h.split('.');
      if (sub) {
        obj[k] = { ...((obj[k] as Record<string, unknown>) ?? {}), [sub]: raw };
      } else obj[k] = raw;
    });
    const res = validate<T>(collection, obj, { dotDecimal });
    if (!res.ok) {
      errors.push({ line: idx + 2, messages: Object.values(res.errors) });
      return;
    }
    const base = { id: obj.id, createdAt: obj.createdAt, updatedAt: obj.updatedAt };
    records.push((validBase(base) ? { ...res.value, ...base } : { ...res.value }) as Partial<BaseEntity> & T);
  });
  return { records, errors, unknownColumns };
}
