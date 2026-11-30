import { useMemo } from 'react';
import { useCollection, useForm } from '../../app/hooks';
import { deleteRecord, numStr, saveRecord } from '../../app/actions';
import { store } from '../../core/store';
import { todayIso } from '../../core/util';
import type { Transaction, TransactionKind } from '../../core/types';
import { Button, CurrencySelect, DateInput, NumberInput, Segmented, Select, Sheet, TextInput } from '../../ui/primitives';

export function TransactionForm({ editing, onClose, preset }: { editing: Transaction | null; onClose: () => void; preset?: Partial<Transaction> }) {
  const txs = useCollection('transactions');
  const contacts = useCollection('contacts');
  const deals = useCollection('deals');
  const projects = useCollection('projects');
  const src = editing ?? preset;
  const f = useForm({
    date: src?.date ?? todayIso(),
    kind: src?.kind ?? ('expense' as TransactionKind),
    amount: numStr(src?.amount),
    currency: src?.currency ?? store.getSettings().baseCurrency,
    category: src?.category ?? '',
    description: src?.description ?? '',
    contactId: src?.contactId ?? '',
    dealId: src?.dealId ?? '',
    projectId: src?.projectId ?? '',
  });
  const v = f.values;
  const categories = useMemo(() => [...new Set(txs.filter((t) => t.kind === v.kind).map((t) => t.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'el')), [txs, v.kind]);
  const save = async () => (await saveRecord('transactions', editing?.id ?? null, v, f.setErrors)) && onClose();

  return (
    <Sheet open onClose={onClose} title={editing ? 'Κίνηση' : 'Νέα κίνηση'} footer={
      <>
        {editing && <Button variant="danger" icon="trash" aria-label="Διαγραφή" onClick={async () => (await deleteRecord('transactions', editing.id, editing.description || editing.category || 'κίνηση')) && onClose()} />}
        <span className="spacer" />
        <Button onClick={onClose}>Άκυρο</Button>
        <Button variant="primary" onClick={save}>Αποθήκευση</Button>
      </>
    }>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Segmented label="Τύπος" value={v.kind} onChange={(x) => f.set('kind', x)} options={[{ value: 'income', label: 'Έσοδο' }, { value: 'expense', label: 'Έξοδο' }]} />
        <div className="form-row">
          <NumberInput label="Ποσό" required value={v.amount} onChange={(x) => f.set('amount', x)} error={f.errors.amount} hint="Καθαρό ποσό, όπως θέλετε να μετρά στα αποτελέσματα" />
          <CurrencySelect value={v.currency} onChange={(x) => f.set('currency', x)} error={f.errors.currency} />
        </div>
        <DateInput label="Ημερομηνία" required value={v.date} onChange={(x) => f.set('date', x)} error={f.errors.date} />
        <TextInput label="Κατηγορία" value={v.category} onChange={(x) => f.set('category', x)} error={f.errors.category} placeholder={v.kind === 'income' ? 'π.χ. Πωλήσεις' : 'π.χ. Ενοίκιο, Μεταφορικά'} />
        {categories.length > 0 && (
          <div className="chips" aria-label="Προηγούμενες κατηγορίες">
            {categories.slice(0, 12).map((c) => <button type="button" key={c} className={`chip ${v.category === c ? 'on' : ''}`} onClick={() => f.set('category', c)}>{c}</button>)}
          </div>
        )}
        <TextInput label="Περιγραφή" value={v.description} onChange={(x) => f.set('description', x)} error={f.errors.description} />
        <Select label="Επαφή" value={v.contactId ?? ''} onChange={(x) => f.set('contactId', x)} options={[{ value: '', label: '—' }, ...contacts.map((c) => ({ value: c.id, label: c.name }))]} />
        <Select label="Συμφωνία" value={v.dealId ?? ''} onChange={(x) => f.set('dealId', x)} options={[{ value: '', label: '—' }, ...deals.map((d) => ({ value: d.id, label: d.title }))]} />
        {projects.length > 0 && <Select label="Έργο" value={v.projectId ?? ''} onChange={(x) => f.set('projectId', x)} options={[{ value: '', label: '—' }, ...projects.map((p) => ({ value: p.id, label: p.title }))]} hint="Τα έξοδα μετρούν στον προϋπολογισμό του έργου." />}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
