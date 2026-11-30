/**
 * Persistence backends.
 *
 * IndexedDB is the primary store (durable, large quota, works offline, available in iOS Safari
 * and in installed home-screen apps). A memory backend is used for tests and as a last-resort
 * fallback when IndexedDB is unavailable — the UI warns the user in that case.
 */
import { COLLECTIONS, type CollectionName } from './types';

export const DB_NAME = 'business-os';
export const DB_VERSION = 2; // v2: Market Intelligence stores (sources, industries, competitors, insights)
export type StoreName = CollectionName | 'activity';
export const DATA_STORES: StoreName[] = [...COLLECTIONS, 'activity'];

export interface StorageBackend {
  readonly kind: 'indexeddb' | 'memory';
  getAll<T>(store: StoreName): Promise<T[]>;
  put<T extends { id: string }>(store: StoreName, value: T): Promise<void>;
  delete(store: StoreName, ids: string[]): Promise<void>;
  getMeta<T>(key: string): Promise<T | undefined>;
  setMeta<T>(key: string, value: T): Promise<void>;
  /** Atomically replaces the given stores' contents (used by restore). */
  replace(data: Partial<Record<StoreName, { id: string }[]>>): Promise<void>;
  /** Atomically upserts records into several stores (used by imports). */
  putMany(data: Partial<Record<StoreName, { id: string }[]>>): Promise<void>;
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
  });
}

export function openIndexedDb(factory: IDBFactory = indexedDB, name = DB_NAME): Promise<StorageBackend> {
  return new Promise((resolve, reject) => {
    const open = factory.open(name, DB_VERSION);
    open.onupgradeneeded = () => {
      const db = open.result;
      // Migrations are additive and keyed on version; v1 creates everything.
      for (const s of DATA_STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    open.onerror = () => reject(open.error);
    open.onblocked = () => reject(new Error('Η βάση δεδομένων είναι ανοιχτή σε άλλη καρτέλα με παλαιότερη έκδοση.'));
    open.onsuccess = () => {
      const db = open.result;
      db.onversionchange = () => db.close();
      resolve({
        kind: 'indexeddb',
        async getAll<T>(store: StoreName) {
          return req(db.transaction(store, 'readonly').objectStore(store).getAll()) as Promise<T[]>;
        },
        async put(store, value) {
          const tx = db.transaction(store, 'readwrite');
          tx.objectStore(store).put(value);
          await done(tx);
        },
        async delete(store, ids) {
          const tx = db.transaction(store, 'readwrite');
          const os = tx.objectStore(store);
          for (const id of ids) os.delete(id);
          await done(tx);
        },
        async getMeta<T>(key: string) {
          return req(db.transaction('meta', 'readonly').objectStore('meta').get(key)) as Promise<T | undefined>;
        },
        async setMeta(key, value) {
          const tx = db.transaction('meta', 'readwrite');
          tx.objectStore('meta').put(value, key);
          await done(tx);
        },
        async replace(data) {
          const stores = Object.keys(data) as StoreName[];
          if (!stores.length) return;
          const tx = db.transaction(stores, 'readwrite');
          for (const s of stores) {
            const os = tx.objectStore(s);
            os.clear();
            for (const v of data[s] ?? []) os.put(v);
          }
          await done(tx);
        },
        async putMany(data) {
          const stores = Object.keys(data) as StoreName[];
          if (!stores.length) return;
          const tx = db.transaction(stores, 'readwrite');
          for (const s of stores) {
            const os = tx.objectStore(s);
            for (const v of data[s] ?? []) os.put(v);
          }
          await done(tx);
        },
      });
    };
  });
}

export function memoryBackend(): StorageBackend {
  const stores = new Map<string, Map<string, unknown>>();
  const meta = new Map<string, unknown>();
  const s = (name: string) => {
    let m = stores.get(name);
    if (!m) stores.set(name, (m = new Map()));
    return m;
  };
  const clone = <T>(v: T): T => structuredClone(v);
  return {
    kind: 'memory',
    async getAll<T>(store: StoreName) {
      return [...s(store).values()].map(clone) as T[];
    },
    async put(store, value) {
      s(store).set(value.id, clone(value));
    },
    async delete(store, ids) {
      for (const id of ids) s(store).delete(id);
    },
    async getMeta<T>(key: string) {
      return clone(meta.get(key)) as T | undefined;
    },
    async setMeta(key, value) {
      meta.set(key, clone(value));
    },
    async replace(data) {
      for (const [name, rows] of Object.entries(data)) {
        const m = s(name);
        m.clear();
        for (const r of rows ?? []) m.set(r.id, clone(r));
      }
    },
    async putMany(data) {
      for (const [name, rows] of Object.entries(data)) for (const r of rows ?? []) s(name).set(r.id, clone(r));
    },
  };
}
