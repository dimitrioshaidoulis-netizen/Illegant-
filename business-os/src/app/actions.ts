/** Shared UI actions: save with field errors, confirmed delete, file download/share, CSV export. */
import { store, ValidationError } from '../core/store';
import { toCsv, type CsvDialect } from '../core/csv';
import type { CollectionMap, CollectionName, BaseEntity } from '../core/types';
import { confirmAction, toast, toastError } from '../ui/primitives';
import { COLLECTION_LABEL } from '../ui/labels';

type Input<K extends CollectionName> = Omit<CollectionMap[K], keyof BaseEntity>;

export async function saveRecord<K extends CollectionName>(
  c: K,
  id: string | null,
  values: Record<string, unknown>,
  setErrors: (e: Record<string, string>) => void,
): Promise<CollectionMap[K] | null> {
  try {
    const rec = id ? await store.update(c, id, values as Partial<Input<K>>) : await store.create(c, values as Input<K>);
    setErrors({});
    toast(id ? 'Οι αλλαγές αποθηκεύτηκαν' : 'Καταχωρήθηκε');
    return rec;
  } catch (e) {
    if (e instanceof ValidationError) {
      setErrors(e.errors);
      toast('Ελέγξτε τα επισημασμένα πεδία', 'error');
    } else toastError(e);
    return null;
  }
}

export async function deleteRecord(c: CollectionName, id: string, label: string, extra = ''): Promise<boolean> {
  const ok = await confirmAction({ title: 'Διαγραφή;', text: `Θα διαγραφεί οριστικά: «${label}». ${extra}`.trim() });
  if (!ok) return false;
  try {
    await store.remove(c, id);
    toast('Διαγράφηκε');
    return true;
  } catch (e) {
    toastError(e);
    return false;
  }
}

export async function downloadFile(filename: string, content: string, mime: string): Promise<void> {
  const blob = new Blob([content], { type: mime });
  // On iPhone (especially as a home-screen app) the share sheet is the reliable way to save to Files.
  const file = typeof File !== 'undefined' ? new File([blob], filename, { type: mime }) : null;
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIos && file && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export async function exportCsv(c: CollectionName, dialect: CsvDialect = 'excel-gr', rows?: { id: string }[]): Promise<void> {
  const data = (rows ?? store.list(c)) as never[];
  await downloadFile(`business-os-${c}-${stamp()}.csv`, toCsv(c, data, dialect), 'text/csv;charset=utf-8');
  toast(`Εξαγωγή: ${COLLECTION_LABEL[c]} (${data.length})`);
}

export function readFileText(file: File): Promise<string> {
  return file.text();
}

/** Converts a stored number to the string a NumberInput shows (Greek decimal comma). */
export function numStr(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '';
  return String(n).replace('.', ',');
}
