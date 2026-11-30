import { useCollection, useForm } from '../../app/hooks';
import { deleteRecord, numStr, saveRecord } from '../../app/actions';
import { formatMoney, formatPercent, parseNumber } from '../../core/money';
import { store } from '../../core/store';
import { dealMetrics } from '../../finance/deal';
import type { Deal, DealStatus } from '../../core/types';
import { Button, CurrencySelect, DateInput, KV, NumberInput, RatingInput, Segmented, Select, Sheet, TextArea, TextInput } from '../../ui/primitives';
import { DEAL_STATUS } from '../../ui/labels';

type ExpenseRow = { label: string; amount: string };

export function DealForm({ editing, onClose, onSaved, duplicateOf }: { editing: Deal | null; onClose: () => void; onSaved?: (d: Deal) => void; duplicateOf?: Deal }) {
  const contacts = useCollection('contacts');
  const src = editing ?? duplicateOf;
  const f = useForm({
    title: src ? (duplicateOf ? `${src.title} (αντίγραφο)` : src.title) : '',
    status: src?.status ?? ('draft' as DealStatus),
    product: src?.product ?? '',
    quantity: numStr(src?.quantity ?? 1),
    unit: src?.unit ?? 'τεμ.',
    purchasePrice: numStr(src?.purchasePrice),
    sellingPrice: numStr(src?.sellingPrice),
    currency: src?.currency ?? store.getSettings().baseCurrency,
    transportCost: numStr(src?.transportCost ?? 0),
    expenses: (src?.expenses ?? []).map((e) => ({ label: e.label, amount: numStr(e.amount) })) as ExpenseRow[],
    commissionType: src?.commissionType ?? ('percent' as 'percent' | 'fixed'),
    commissionValue: numStr(src?.commissionValue ?? 0),
    riskLevel: src?.riskLevel ?? 3,
    risks: src?.risks ?? '',
    negotiationNotes: src?.negotiationNotes ?? '',
    supplierId: src?.supplierId ?? '',
    buyerId: src?.buyerId ?? '',
    expectedCloseDate: src?.expectedCloseDate ?? '',
    tags: (src?.tags ?? []).join(', '),
  });
  const v = f.values;
  const p = (s: string) => parseNumber(s) ?? 0;
  const m = dealMetrics({
    quantity: p(v.quantity), purchasePrice: p(v.purchasePrice), sellingPrice: p(v.sellingPrice), transportCost: p(v.transportCost),
    expenses: v.expenses.map((e) => ({ label: e.label, amount: p(e.amount) })), commissionType: v.commissionType, commissionValue: p(v.commissionValue),
  });
  const setExp = (i: number, patch: Partial<ExpenseRow>) => f.set('expenses', v.expenses.map((e, j) => (j === i ? { ...e, ...patch } : e)));

  const save = async () => {
    const rec = await saveRecord('deals', editing?.id ?? null, v, f.setErrors);
    if (rec) {
      onSaved?.(rec);
      onClose();
    }
  };
  const contactOpts = (kind?: string) => [{ value: '', label: '—' }, ...contacts.filter((c) => !kind || c.kind === kind || c.id === v.supplierId || c.id === v.buyerId).map((c) => ({ value: c.id, label: c.company ? `${c.name} · ${c.company}` : c.name }))];

  return (
    <Sheet open wide onClose={onClose} title={editing ? 'Επεξεργασία συμφωνίας' : 'Νέα συμφωνία'} footer={
      <>
        {editing && <Button variant="danger" icon="trash" aria-label="Διαγραφή" onClick={async () => { if (await deleteRecord('deals', editing.id, editing.title, 'Οι συνδεδεμένες κινήσεις θα παραμείνουν.')) { onClose(); location.hash = '#/deals'; } }} />}
        <span className="spacer" />
        <Button onClick={onClose}>Άκυρο</Button>
        <Button variant="primary" onClick={save}>Αποθήκευση</Button>
      </>
    }>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextInput label="Τίτλος" required value={v.title} onChange={(x) => f.set('title', x)} error={f.errors.title} placeholder="π.χ. 2 παλέτες ελαιόλαδο προς Γερμανία" />
        <div className="form-row">
          <Select label="Κατάσταση" value={v.status} onChange={(x) => f.set('status', x)} options={Object.entries(DEAL_STATUS).map(([value, label]) => ({ value: value as DealStatus, label }))} />
          <DateInput label="Εκτ. κλείσιμο" value={v.expectedCloseDate ?? ''} onChange={(x) => f.set('expectedCloseDate', x)} error={f.errors.expectedCloseDate} />
        </div>

        <fieldset className="fieldset">
          <legend>Προϊόν & τιμές</legend>
          <TextInput label="Προϊόν" value={v.product} onChange={(x) => f.set('product', x)} />
          <div className="form-row three">
            <NumberInput label="Ποσότητα" required value={v.quantity} onChange={(x) => f.set('quantity', x)} error={f.errors.quantity} />
            <TextInput label="Μονάδα" value={v.unit} onChange={(x) => f.set('unit', x)} />
            <CurrencySelect value={v.currency} onChange={(x) => f.set('currency', x)} />
          </div>
          <div className="form-row">
            <NumberInput label="Τιμή αγοράς / μον." required value={v.purchasePrice} onChange={(x) => f.set('purchasePrice', x)} error={f.errors.purchasePrice} />
            <NumberInput label="Τιμή πώλησης / μον." required value={v.sellingPrice} onChange={(x) => f.set('sellingPrice', x)} error={f.errors.sellingPrice} />
          </div>
        </fieldset>

        <fieldset className="fieldset">
          <legend>Κόστη</legend>
          <NumberInput label="Μεταφορικά (σύνολο)" value={v.transportCost} onChange={(x) => f.set('transportCost', x)} error={f.errors.transportCost} />
          {v.expenses.map((e, i) => (
            <div key={i} className="form-row expense-row">
              <TextInput label={`Έξοδο ${i + 1}`} value={e.label} onChange={(x) => setExp(i, { label: x })} error={f.errors[`expenses.${i}.label`]} placeholder="π.χ. Τελωνείο, ασφάλιση" />
              <NumberInput label="Ποσό" value={e.amount} onChange={(x) => setExp(i, { amount: x })} error={f.errors[`expenses.${i}.amount`]} />
              <Button variant="plain" icon="trash" aria-label={`Αφαίρεση εξόδου ${i + 1}`} onClick={() => f.set('expenses', v.expenses.filter((_, j) => j !== i))} />
            </div>
          ))}
          <Button size="sm" variant="plain" icon="plus" onClick={() => f.set('expenses', [...v.expenses, { label: '', amount: '' }])}>Πρόσθετο έξοδο</Button>
          <div className="field">
            <span className="field-label">Προμήθεια</span>
            <Segmented label="Τύπος προμήθειας" size="sm" value={v.commissionType} onChange={(x) => f.set('commissionType', x)} options={[{ value: 'percent', label: '% επί πώλησης' }, { value: 'fixed', label: 'Σταθερό ποσό' }]} />
          </div>
          <NumberInput label={v.commissionType === 'percent' ? 'Ποσοστό προμήθειας' : 'Ποσό προμήθειας'} suffix={v.commissionType === 'percent' ? '%' : v.currency} value={v.commissionValue} onChange={(x) => f.set('commissionValue', x)} error={f.errors.commissionValue} />
        </fieldset>

        <div className="live-metrics" aria-live="polite">
          <KV k="Έσοδα" v={formatMoney(m.revenue, v.currency)} />
          <KV k="Συνολικό κόστος" v={formatMoney(m.totalCosts, v.currency)} />
          <KV k="Καθαρό κέρδος" v={formatMoney(m.netProfit, v.currency)} strong tone={m.netProfit < 0 ? 'neg' : 'pos'} />
          <KV k="Περιθώριο" v={formatPercent(m.marginPct)} />
        </div>

        <fieldset className="fieldset">
          <legend>Μέρη</legend>
          <div className="form-row">
            <Select label="Προμηθευτής" value={v.supplierId ?? ''} onChange={(x) => f.set('supplierId', x)} options={contactOpts('supplier')} />
            <Select label="Αγοραστής" value={v.buyerId ?? ''} onChange={(x) => f.set('buyerId', x)} options={contactOpts('customer')} />
          </div>
          {contacts.length === 0 && <p className="field-hint">Προσθέστε επαφές στις <a href="#/contacts">Σχέσεις</a> για να τις συνδέσετε.</p>}
        </fieldset>

        <RatingInput label="Επίπεδο κινδύνου" low="Χαμηλό" high="Πολύ υψηλό" value={v.riskLevel} onChange={(x) => f.set('riskLevel', x as Deal['riskLevel'])} />
        <TextArea label="Κίνδυνοι" value={v.risks} onChange={(x) => f.set('risks', x)} placeholder="Πληρωμή, ποιότητα, παράδοση, συναλλαγματικός, νομικός…" />
        <TextArea label="Σημειώσεις διαπραγμάτευσης" rows={4} value={v.negotiationNotes} onChange={(x) => f.set('negotiationNotes', x)} />
        <TextInput label="Ετικέτες" value={v.tags} onChange={(x) => f.set('tags', x)} hint="Χωρίστε με κόμμα" />
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
