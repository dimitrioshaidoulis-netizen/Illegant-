/**
 * Referential integrity, declared once.
 *
 * Every link between collections is listed here with what happens when the target is deleted:
 *   cascade — the referring record is deleted too (e.g. a contact's interactions)
 *   nullify — the reference is cleared (e.g. a transaction keeps existing without its deal)
 *   remove  — the id is removed from a list of references (e.g. an insight's sources)
 * `planDelete` turns a delete request into the exact set of deletes and updates, as a pure
 * function, so the rules are unit-tested and the store applies them atomically.
 */
import type { CollectionMap, CollectionName } from './types';

export type RefRule =
  | { from: CollectionName; field: string; kind: 'ref'; to: CollectionName; onDelete: 'cascade' | 'nullify' }
  | { from: CollectionName; field: string; kind: 'reflist'; to: CollectionName; onDelete: 'remove' }
  | { from: CollectionName; field: string; subfield: string; kind: 'listref'; to: CollectionName; onDelete: 'nullify' };

export const REFERENCES: RefRule[] = [
  { from: 'interactions', field: 'contactId', kind: 'ref', to: 'contacts', onDelete: 'cascade' },
  { from: 'followups', field: 'contactId', kind: 'ref', to: 'contacts', onDelete: 'cascade' },
  { from: 'deals', field: 'supplierId', kind: 'ref', to: 'contacts', onDelete: 'nullify' },
  { from: 'deals', field: 'buyerId', kind: 'ref', to: 'contacts', onDelete: 'nullify' },
  { from: 'transactions', field: 'contactId', kind: 'ref', to: 'contacts', onDelete: 'nullify' },
  { from: 'transactions', field: 'dealId', kind: 'ref', to: 'deals', onDelete: 'nullify' },
  { from: 'opportunities', field: 'industryId', kind: 'ref', to: 'industries', onDelete: 'nullify' },
  { from: 'competitors', field: 'industryId', kind: 'ref', to: 'industries', onDelete: 'nullify' },
  { from: 'insights', field: 'industryId', kind: 'ref', to: 'industries', onDelete: 'nullify' },
  { from: 'competitors', field: 'opportunityIds', kind: 'reflist', to: 'opportunities', onDelete: 'remove' },
  { from: 'insights', field: 'opportunityIds', kind: 'reflist', to: 'opportunities', onDelete: 'remove' },
  { from: 'insights', field: 'competitorIds', kind: 'reflist', to: 'competitors', onDelete: 'remove' },
  { from: 'insights', field: 'sourceIds', kind: 'reflist', to: 'sources', onDelete: 'remove' },
  { from: 'competitors', field: 'prices', subfield: 'sourceId', kind: 'listref', to: 'sources', onDelete: 'nullify' },
  { from: 'projects', field: 'objectiveId', kind: 'ref', to: 'objectives', onDelete: 'nullify' },
  { from: 'projects', field: 'opportunityId', kind: 'ref', to: 'opportunities', onDelete: 'nullify' },
  { from: 'milestones', field: 'projectId', kind: 'ref', to: 'projects', onDelete: 'cascade' },
  { from: 'tasks', field: 'projectId', kind: 'ref', to: 'projects', onDelete: 'cascade' },
  { from: 'decisions', field: 'projectId', kind: 'ref', to: 'projects', onDelete: 'nullify' },
  { from: 'decisions', field: 'dealId', kind: 'ref', to: 'deals', onDelete: 'nullify' },
  { from: 'transactions', field: 'projectId', kind: 'ref', to: 'projects', onDelete: 'nullify' },
];

type Data = { [K in CollectionName]: CollectionMap[K][] };
type Row = Record<string, unknown> & { id: string };

export interface DeletePlan {
  deletes: Partial<Record<CollectionName, string[]>>;
  updates: Partial<Record<CollectionName, Row[]>>;
}

/** Computes everything that must change when `id` in `collection` is deleted (cascades are followed recursively). */
export function planDelete(data: Data, collection: CollectionName, id: string, now: string): DeletePlan {
  const deleted = new Map<CollectionName, Set<string>>();
  const updated = new Map<CollectionName, Map<string, Row>>();
  const isDeleted = (c: CollectionName, x: string) => deleted.get(c)?.has(x) ?? false;
  const current = (c: CollectionName, r: Row): Row => updated.get(c)?.get(r.id) ?? r;
  const put = (c: CollectionName, r: Row) => {
    if (!updated.has(c)) updated.set(c, new Map());
    updated.get(c)!.set(r.id, { ...r, updatedAt: now });
  };

  const visit = (c: CollectionName, target: string) => {
    if (isDeleted(c, target)) return;
    if (!deleted.has(c)) deleted.set(c, new Set());
    deleted.get(c)!.add(target);
    for (const rule of REFERENCES) {
      if (rule.to !== c) continue;
      for (const raw of data[rule.from] as unknown as Row[]) {
        if (isDeleted(rule.from, raw.id)) continue;
        const r = current(rule.from, raw);
        if (rule.kind === 'ref') {
          if (r[rule.field] !== target) continue;
          if (rule.onDelete === 'cascade') visit(rule.from, r.id);
          else put(rule.from, { ...r, [rule.field]: null });
        } else if (rule.kind === 'reflist') {
          const list = (r[rule.field] as string[] | undefined) ?? [];
          if (list.includes(target)) put(rule.from, { ...r, [rule.field]: list.filter((x) => x !== target) });
        } else {
          const list = (r[rule.field] as Record<string, unknown>[] | undefined) ?? [];
          if (list.some((it) => it[rule.subfield] === target))
            put(rule.from, { ...r, [rule.field]: list.map((it) => (it[rule.subfield] === target ? { ...it, [rule.subfield]: null } : it)) });
        }
      }
    }
  };
  visit(collection, id);

  const plan: DeletePlan = { deletes: {}, updates: {} };
  for (const [c, ids] of deleted) plan.deletes[c] = [...ids];
  for (const [c, rows] of updated) {
    const live = [...rows.values()].filter((r) => !isDeleted(c, r.id));
    if (live.length) plan.updates[c] = live;
  }
  return plan;
}

/** Records that still point at `id` (for "used by N items" warnings before deleting). */
export function countReferrers(data: Data, collection: CollectionName, id: string): number {
  let n = 0;
  for (const rule of REFERENCES) {
    if (rule.to !== collection) continue;
    for (const r of data[rule.from] as unknown as Row[]) {
      if (rule.kind === 'ref' && r[rule.field] === id) n++;
      else if (rule.kind === 'reflist' && ((r[rule.field] as string[]) ?? []).includes(id)) n++;
      else if (rule.kind === 'listref' && ((r[rule.field] as Record<string, unknown>[]) ?? []).some((it) => it[rule.subfield] === id)) n++;
    }
  }
  return n;
}
