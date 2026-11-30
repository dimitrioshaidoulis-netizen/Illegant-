import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { store } from '../core/store';
import type { CollectionMap, CollectionName, Settings } from '../core/types';

/** Re-renders whenever the store changes. Data is read synchronously from the store cache. */
export function useStoreVersion(): number {
  return useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion);
}

export function useCollection<K extends CollectionName>(c: K): CollectionMap[K][] {
  useStoreVersion();
  return store.list(c);
}

export function useSettings(): Settings {
  useStoreVersion();
  return store.getSettings();
}

/** Hash-based routing: works on any static host (GitHub Pages, Netlify, Cloudflare) with no server config. */
function currentPath(): string {
  const h = window.location.hash.replace(/^#/, '');
  return h.startsWith('/') ? h : '/';
}

export function useRoute(): string[] {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    const on = () => setPath(currentPath());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return path.split('?')[0].split('/').filter(Boolean);
}

export function navigate(path: string): void {
  window.location.hash = path;
}

export function useMediaQuery(q: string): boolean {
  const get = useCallback(() => window.matchMedia(q).matches, [q]);
  const [m, setM] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

/** Simple string-backed form state; values are validated/coerced by the schema on save. */
export function useForm<T extends Record<string, unknown>>(initial: T) {
  const [values, setValues] = useState<T>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = useCallback(<K extends keyof T>(k: K, v: T[K]) => {
    setValues((s) => ({ ...s, [k]: v }));
    setErrors((e) => {
      if (!e[k as string]) return e;
      const { [k as string]: _, ...rest } = e;
      return rest;
    });
  }, []);
  return { values, set, setValues, errors, setErrors };
}
