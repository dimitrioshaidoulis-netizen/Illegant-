/**
 * Repository layer: in-memory cache over a StorageBackend, with change notifications,
 * validation on every write, an activity log and referential clean-up on delete.
 *
 * Personal business data is small (thousands of rows, not millions), so the whole dataset is
 * loaded once at start-up. Reads are synchronous from the cache; writes go to storage first and
 * update the cache only after the storage transaction commits — the UI never shows data that
 * wasn't saved.
 */
import { memoryBackend, type StorageBackend } from './db';
import { validate } from './schema';
import { DEFAULT_WEIGHTS } from '../finance/scoring';
import { DEFAULT_CURRENCY } from './money';
import { nowIso, uuid } from './util';
import {
  COLLECTIONS,
  type Activity,
  type ActivityAction,
  type BaseEntity,
  type CollectionMap,
  type CollectionName,
  type Settings,
} from './types';

export const ACTIVITY_LIMIT = 500;

export const DEFAULT_SETTINGS: Settings = {
  baseCurrency: DEFAULT_CURRENCY,
  theme: 'system',
  fxRates: {},
  scoringWeights: { ...DEFAULT_WEIGHTS },
  lastBackupAt: null,
};

export class ValidationError extends Error {
  constructor(public errors: Record<string, string>) {
    super(Object.values(errors)[0] ?? 'Μη έγκυρα δεδομένα');
  }
}

type Data = { [K in CollectionName]: CollectionMap[K][] };
type Input<K extends CollectionName> = Omit<CollectionMap[K], keyof BaseEntity>;

const LABEL_FIELDS = ['title', 'name', 'description', 'summary', 'note'];
export function labelOf(rec: unknown): string {
  const r = rec as Record<string, unknown>;
  for (const f of LABEL_FIELDS) if (typeof r?.[f] === 'string' && r[f]) return (r[f] as string).slice(0, 80);
  return '';
}

export class Store {
  private data = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Data;
  private activity: Activity[] = [];
  private settings: Settings = { ...DEFAULT_SETTINGS };
  private listeners = new Set<() => void>();
  private version = 0;
  backend: StorageBackend = memoryBackend();
  ready = false;

  async init(backend: StorageBackend): Promise<void> {
    this.backend = backend;
    for (const c of COLLECTIONS) (this.data as Record<string, unknown[]>)[c] = await backend.getAll(c);
    this.activity = (await backend.getAll<Activity>('activity')).sort((a, b) => b.at.localeCompare(a.at));
    const s = await backend.getMeta<Partial<Settings>>('settings');
    this.settings = { ...DEFAULT_SETTINGS, ...(s ?? {}), scoringWeights: { ...DEFAULT_WEIGHTS, ...(s?.scoringWeights ?? {}) } };
    this.ready = true;
    this.emit();
  }

  /* ----- subscription (useSyncExternalStore-compatible) ----- */
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getVersion = (): number => this.version;
  private emit() {
    this.version++;
    for (const l of this.listeners) l();
  }

  /* ----- reads ----- */
  list<K extends CollectionName>(c: K): CollectionMap[K][] {
    return this.data[c];
  }
  get<K extends CollectionName>(c: K, id: string | null | undefined): CollectionMap[K] | undefined {
    if (!id) return undefined;
    return this.data[c].find((r) => r.id === id);
  }
  getSettings(): Settings {
    return this.settings;
  }
  getActivity(): Activity[] {
    return this.activity;
  }
  snapshot(): { data: Data; activity: Activity[]; settings: Settings } {
    return { data: this.data, activity: this.activity, settings: this.settings };
  }

  /* ----- writes ----- */
  async create<K extends CollectionName>(c: K, input: Input<K>): Promise<CollectionMap[K]> {
    const res = validate<Input<K>>(c, input);
    if (!res.ok) throw new ValidationError(res.errors);
    const now = nowIso();
    const rec = { ...res.value, id: uuid(), createdAt: now, updatedAt: now } as CollectionMap[K];
    await this.backend.put(c, rec);
    this.data[c] = [...this.data[c], rec] as Data[K];
    await this.log('create', c, rec.id, labelOf(rec));
    this.emit();
    return rec;
  }

  async update<K extends CollectionName>(c: K, id: string, patch: Partial<Input<K>>): Promise<CollectionMap[K]> {
    const existing = this.get(c, id);
    if (!existing) throw new Error('Η εγγραφή δεν βρέθηκε.');
    const { id: _i, createdAt, updatedAt: _u, ...rest } = { ...existing, ...patch } as CollectionMap[K];
    const res = validate<Input<K>>(c, rest);
    if (!res.ok) throw new ValidationError(res.errors);
    const rec = { ...res.value, id, createdAt, updatedAt: nowIso() } as CollectionMap[K];
    await this.backend.put(c, rec);
    this.data[c] = this.data[c].map((r) => (r.id === id ? rec : r)) as Data[K];
    await this.log('update', c, id, labelOf(rec));
    this.emit();
    return rec;
  }

  /**
   * Deletes a record and cleans up what depends on it:
   *  - contact → its interactions & follow-ups are deleted; references in deals/transactions are cleared
   *  - deal    → references in transactions are cleared (the money still happened)
   */
  async remove(c: CollectionName, id: string): Promise<void> {
    const existing = this.get(c, id);
    if (!existing) return;
    const label = labelOf(existing);
    const now = nowIso();
    const updates: Partial<Record<CollectionName, { id: string }[]>> = {};
    const deletes: Partial<Record<CollectionName, string[]>> = { [c]: [id] };

    if (c === 'contacts') {
      deletes.interactions = this.data.interactions.filter((x) => x.contactId === id).map((x) => x.id);
      deletes.followups = this.data.followups.filter((x) => x.contactId === id).map((x) => x.id);
      updates.deals = this.data.deals
        .filter((d) => d.supplierId === id || d.buyerId === id)
        .map((d) => ({ ...d, supplierId: d.supplierId === id ? null : d.supplierId, buyerId: d.buyerId === id ? null : d.buyerId, updatedAt: now }));
      updates.transactions = this.data.transactions.filter((t) => t.contactId === id).map((t) => ({ ...t, contactId: null, updatedAt: now }));
    }
    if (c === 'deals') {
      updates.transactions = this.data.transactions.filter((t) => t.dealId === id).map((t) => ({ ...t, dealId: null, updatedAt: now }));
    }

    for (const [store, ids] of Object.entries(deletes)) if (ids?.length) await this.backend.delete(store as CollectionName, ids);
    const nonEmpty = Object.fromEntries(Object.entries(updates).filter(([, v]) => v && v.length));
    if (Object.keys(nonEmpty).length) await this.backend.putMany(nonEmpty);

    for (const [store, ids] of Object.entries(deletes)) {
      const set = new Set(ids);
      (this.data as Record<string, { id: string }[]>)[store] = (this.data as Record<string, { id: string }[]>)[store].filter((r) => !set.has(r.id));
    }
    for (const [store, rows] of Object.entries(nonEmpty)) {
      const byId = new Map(rows!.map((r) => [r.id, r]));
      (this.data as Record<string, { id: string }[]>)[store] = (this.data as Record<string, { id: string }[]>)[store].map((r) => byId.get(r.id) ?? r);
    }
    await this.log('delete', c, id, label);
    this.emit();
  }

  /** Upserts already-validated records (from CSV/JSON import). Records without ids get new ones. */
  async importRecords<K extends CollectionName>(c: K, records: (Partial<BaseEntity> & Input<K>)[]): Promise<{ created: number; updated: number }> {
    const now = nowIso();
    let created = 0;
    let updated = 0;
    const existing = new Map(this.data[c].map((r) => [r.id, r]));
    const rows = records.map((r) => {
      if (r.id && existing.has(r.id)) updated++;
      else created++;
      return { ...r, id: r.id ?? uuid(), createdAt: r.createdAt ?? now, updatedAt: r.updatedAt ?? now } as CollectionMap[K];
    });
    await this.backend.putMany({ [c]: rows });
    for (const r of rows) existing.set(r.id, r);
    this.data[c] = [...existing.values()] as Data[K];
    await this.log('import', c, null, `${rows.length} εγγραφές`);
    this.emit();
    return { created, updated };
  }

  /** Replaces the full dataset (restore). Atomic at the storage level. */
  async replaceAll(data: Data, settings: Settings | null, activity: Activity[] = []): Promise<void> {
    await this.backend.replace({ ...data, activity });
    if (settings) await this.backend.setMeta('settings', settings);
    this.data = structuredClone(data);
    this.activity = [...activity].sort((a, b) => b.at.localeCompare(a.at));
    if (settings) this.settings = settings;
    await this.log('restore', 'system', null, 'Επαναφορά αντιγράφου ασφαλείας');
    this.emit();
  }

  async updateSettings(patch: Partial<Settings>): Promise<Settings> {
    const next = { ...this.settings, ...patch };
    await this.backend.setMeta('settings', next);
    this.settings = next;
    this.emit();
    return next;
  }

  private async log(action: ActivityAction, collection: Activity['collection'], entityId: string | null, label: string) {
    const a: Activity = { id: uuid(), at: nowIso(), action, collection, entityId, label };
    try {
      await this.backend.put('activity', a);
      this.activity = [a, ...this.activity];
      if (this.activity.length > ACTIVITY_LIMIT) {
        const drop = this.activity.slice(ACTIVITY_LIMIT).map((x) => x.id);
        this.activity = this.activity.slice(0, ACTIVITY_LIMIT);
        await this.backend.delete('activity', drop);
      }
    } catch {
      // The activity log is informational; a failure here must not fail the user's actual write.
    }
  }
}

export const store = new Store();
