/**
 * Full backup & restore (JSON), with optional passphrase encryption.
 *
 * Plain format:
 *   { app: "business-os", format: 1, exportedAt, settings, data: { <collection>: [...] }, activity: [...] }
 * Encrypted format (WebCrypto, no third-party code):
 *   { app: "business-os", format: 1, encrypted: true,
 *     kdf: { name: "PBKDF2", hash: "SHA-256", iterations, salt }, cipher: { name: "AES-GCM", iv }, payload }
 *   salt/iv/payload are base64. A wrong passphrase fails the GCM auth tag → clear error, no garbage.
 */
import { DEFAULT_SETTINGS, type Store } from './store';
import { validate, validBase } from './schema';
import { isCurrencyCode } from './money';
import { DEFAULT_WEIGHTS } from '../finance/scoring';
import { COLLECTIONS, sanitizeMobileTabs, type Activity, type CollectionMap, type CollectionName, type Settings } from './types';

export const BACKUP_APP = 'business-os';
export const BACKUP_FORMAT = 3; // 2: Market Intelligence · 3: Business Execution; older formats still restore
const PBKDF2_ITERATIONS = 310_000;

type Data = { [K in CollectionName]: CollectionMap[K][] };

export interface BackupFile {
  app: typeof BACKUP_APP;
  format: number;
  exportedAt: string;
  settings: Settings;
  data: Data;
  activity: Activity[];
}

export interface EncryptedBackupFile {
  app: typeof BACKUP_APP;
  format: number;
  encrypted: true;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string };
  cipher: { name: 'AES-GCM'; iv: string };
  payload: string;
}

export function buildBackup(store: Store): BackupFile {
  const snap = store.snapshot();
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    exportedAt: new Date().toISOString(),
    settings: snap.settings,
    data: snap.data,
    activity: snap.activity,
  };
}

/* ---------- encryption ---------- */

const b64 = (buf: ArrayBuffer | Uint8Array): string => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s: string): Uint8Array<ArrayBuffer> => {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptBackup(backup: BackupFile, passphrase: string): Promise<EncryptedBackupFile> {
  if (passphrase.length < 8) throw new Error('Ο κωδικός πρέπει να έχει τουλάχιστον 8 χαρακτήρες.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, PBKDF2_ITERATIONS);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(backup)));
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    encrypted: true,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: PBKDF2_ITERATIONS, salt: b64(salt) },
    cipher: { name: 'AES-GCM', iv: b64(iv) },
    payload: b64(ct),
  };
}

export async function decryptBackup(file: EncryptedBackupFile, passphrase: string): Promise<unknown> {
  try {
    const key = await deriveKey(passphrase, unb64(file.kdf.salt), file.kdf.iterations);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(file.cipher.iv) }, key, unb64(file.payload));
    return JSON.parse(new TextDecoder().decode(pt));
  } catch {
    throw new Error('Λάθος κωδικός ή κατεστραμμένο αρχείο.');
  }
}

export function isEncrypted(x: unknown): x is EncryptedBackupFile {
  const r = x as Record<string, unknown>;
  return !!r && r.app === BACKUP_APP && r.encrypted === true && typeof r.payload === 'string';
}

/* ---------- parsing & validation ---------- */

export interface ParsedBackup {
  backup: BackupFile;
  counts: Record<CollectionName, number>;
  rejected: { collection: CollectionName; index: number; reason: string }[];
}

function sanitizeSettings(raw: unknown): Settings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<Settings>;
  const fx: Record<string, number> = {};
  for (const [k, v] of Object.entries(s.fxRates ?? {})) if (isCurrencyCode(k) && typeof v === 'number' && v > 0 && Number.isFinite(v)) fx[k] = v;
  const weights = { ...DEFAULT_WEIGHTS };
  for (const k of Object.keys(weights) as (keyof typeof weights)[]) {
    const v = s.scoringWeights?.[k];
    if (typeof v === 'number' && v >= 0 && v <= 100) weights[k] = v;
  }
  return {
    baseCurrency: isCurrencyCode(s.baseCurrency) ? s.baseCurrency : DEFAULT_SETTINGS.baseCurrency,
    theme: s.theme === 'light' || s.theme === 'dark' ? s.theme : 'system',
    fxRates: fx,
    scoringWeights: weights,
    lastBackupAt: typeof s.lastBackupAt === 'string' ? s.lastBackupAt : null,
    mobileTabs: sanitizeMobileTabs(s.mobileTabs),
  };
}

/** Validates an untrusted, already-decrypted backup object record by record. */
export function parseBackup(raw: unknown): ParsedBackup {
  const r = raw as Record<string, unknown>;
  if (!r || typeof r !== 'object' || r.app !== BACKUP_APP) throw new Error('Το αρχείο δεν είναι αντίγραφο ασφαλείας του BUSINESS OS.');
  if (typeof r.format !== 'number' || r.format > BACKUP_FORMAT) throw new Error('Το αρχείο προέρχεται από νεότερη έκδοση της εφαρμογής.');
  const srcData = (r.data && typeof r.data === 'object' ? r.data : {}) as Record<string, unknown>;
  const data = {} as Data;
  const counts = {} as Record<CollectionName, number>;
  const rejected: ParsedBackup['rejected'] = [];
  for (const c of COLLECTIONS) {
    const rows = Array.isArray(srcData[c]) ? (srcData[c] as unknown[]) : [];
    const seen = new Set<string>();
    const out: unknown[] = [];
    rows.forEach((row, index) => {
      if (!validBase(row)) return rejected.push({ collection: c, index, reason: 'Λείπουν ή είναι άκυρα τα id/ημερομηνίες' });
      if (seen.has(row.id)) return rejected.push({ collection: c, index, reason: 'Διπλό id' });
      const v = validate(c, row);
      if (!v.ok) return rejected.push({ collection: c, index, reason: Object.values(v.errors)[0] });
      seen.add(row.id);
      out.push({ ...v.value, id: row.id, createdAt: row.createdAt, updatedAt: row.updatedAt });
    });
    (data as Record<string, unknown[]>)[c] = out;
    counts[c] = out.length;
  }
  const activity = (Array.isArray(r.activity) ? r.activity : [])
    .filter((a): a is Activity => !!a && typeof a === 'object' && typeof (a as Activity).id === 'string' && typeof (a as Activity).at === 'string' && typeof (a as Activity).label === 'string')
    .slice(0, 500)
    .map((a) => ({ id: a.id, at: a.at, action: a.action, collection: a.collection, entityId: a.entityId ?? null, label: String(a.label).slice(0, 120) }));
  return {
    backup: {
      app: BACKUP_APP,
      format: BACKUP_FORMAT,
      exportedAt: typeof r.exportedAt === 'string' ? r.exportedAt : '',
      settings: sanitizeSettings(r.settings),
      data,
      activity,
    },
    counts,
    rejected,
  };
}

/** Merge strategy: union by id; when both sides have a record, the newer `updatedAt` wins. */
export function mergeData(current: Data, incoming: Data): Data {
  const out = {} as Data;
  for (const c of COLLECTIONS) {
    const map = new Map<string, { id: string; updatedAt: string }>(((current[c] ?? []) as { id: string; updatedAt: string }[]).map((x) => [x.id, x]));
    for (const rec of (incoming[c] ?? []) as { id: string; updatedAt: string }[]) {
      const ex = map.get(rec.id);
      if (!ex || rec.updatedAt > ex.updatedAt) map.set(rec.id, rec);
    }
    (out as Record<string, unknown[]>)[c] = [...map.values()];
  }
  return out;
}

export async function restore(store: Store, parsed: ParsedBackup, mode: 'replace' | 'merge'): Promise<void> {
  const snap = store.snapshot();
  if (mode === 'replace') {
    await store.replaceAll(parsed.backup.data, { ...parsed.backup.settings }, parsed.backup.activity);
  } else {
    const merged = mergeData(snap.data, parsed.backup.data);
    await store.replaceAll(merged, null, snap.activity);
  }
}

export function backupFilename(d = new Date(), encrypted = false): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `business-os-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${encrypted ? '.encrypted' : ''}.json`;
}
