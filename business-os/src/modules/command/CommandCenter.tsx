import { useMemo, useState } from 'react';
import { useCollection, useForm, useSettings, useStoreVersion } from '../../app/hooks';
import { deleteRecord, saveRecord } from '../../app/actions';
import { store } from '../../core/store';
import { formatMoney, formatNumber, formatPercent, sumMoney, toBase } from '../../core/money';
import { formatDateTime, relativeDay, todayIso, formatDate } from '../../core/util';
import { periodTotals } from '../../finance/ledger';
import { dealMetrics } from '../../finance/deal';
import { opportunityScore } from '../../finance/scoring';
import type { Decision, Priority, PriorityHorizon } from '../../core/types';
import { Badge, Button, DateInput, Empty, PageHeader, Section, Segmented, Sheet, Stat, TextArea, TextInput, toast, toastError } from '../../ui/primitives';
import { Icon } from '../../ui/icons';
import { ACTION_LABEL, COLLECTION_LABEL, HORIZON } from '../../ui/labels';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Καλημέρα' : h < 18 ? 'Καλό απόγευμα' : 'Καλησπέρα';
};

export function CommandCenter() {
  useStoreVersion();
  const settings = useSettings();
  const txs = useCollection('transactions');
  const deals = useCollection('deals');
  const opps = useCollection('opportunities');
  const followups = useCollection('followups');
  const contacts = useCollection('contacts');
  const priorities = useCollection('priorities');
  const decisions = useCollection('decisions');
  const activity = store.getActivity();
  const today = todayIso();
  const month = today.slice(0, 7);
  const fx = { baseCurrency: settings.baseCurrency, rates: settings.fxRates };
  const cur = settings.baseCurrency;

  const m = useMemo(() => periodTotals(txs, fx, `${month}-01`, `${month}-31`), [txs, settings]);
  const ytd = useMemo(() => periodTotals(txs, fx, `${today.slice(0, 4)}-01-01`, today), [txs, settings]);

  const pipeline = useMemo(() => {
    const open = deals.filter((d) => d.status === 'negotiating' || d.status === 'agreed' || d.status === 'draft');
    const profits: number[] = [];
    let unconverted = 0;
    for (const d of open) {
      const v = toBase(dealMetrics(d).netProfit, d.currency, cur, settings.fxRates);
      if (v === null) unconverted++;
      else profits.push(v);
    }
    return { count: open.length, profit: sumMoney(profits), unconverted };
  }, [deals, settings]);

  const activeOpps = opps.filter((o) => !['rejected', 'launched'].includes(o.status));
  const topOpp = activeOpps
    .map((o) => ({ o, s: opportunityScore(o.ratings, settings.scoringWeights) ?? 0 }))
    .sort((a, b) => b.s - a.s)[0];

  const dueFollowups = followups.filter((f) => !f.done && f.dueDate <= today).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const upcoming = followups.filter((f) => !f.done && f.dueDate > today).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 3);
  const pending = decisions.filter((d) => d.status === 'pending').sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));

  const [priorityForm, setPriorityForm] = useState<Priority | 'new' | null>(null);
  const [decisionForm, setDecisionForm] = useState<Decision | 'new' | null>(null);
  const [deciding, setDeciding] = useState<Decision | null>(null);

  const isEmpty = txs.length + deals.length + opps.length + contacts.length + priorities.length + decisions.length === 0;

  return (
    <div className="page">
      <PageHeader
        title={greeting()}
        subtitle={new Intl.DateTimeFormat('el-GR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}
        actions={<a className="btn btn-plain btn-md btn-icon only-mobile" href="#/settings" aria-label="Ρυθμίσεις"><Icon name="settings" /></a>}
      />

      {isEmpty && (
        <Section className="onboard">
          <h2 className="onboard-title">Ξεκινήστε με τα δικά σας δεδομένα</h2>
          <p className="muted">Το BUSINESS OS δεν περιέχει δείγματα ή εικονικά στοιχεία. Όλοι οι αριθμοί εδώ θα προκύπτουν από όσα καταχωρείτε.</p>
          <ol className="steps">
            <li><a href="#/finance/transactions">Καταχωρήστε έσοδα και έξοδα</a> ή εισαγάγετε CSV από τις <a href="#/settings">Ρυθμίσεις</a>.</li>
            <li><a href="#/opportunities">Αξιολογήστε μια επιχειρηματική ευκαιρία</a>.</li>
            <li><a href="#/deals">Κοστολογήστε μια συμφωνία</a> πριν δεσμευτείτε.</li>
            <li><a href="#/contacts">Προσθέστε πελάτες και προμηθευτές</a> με υπενθυμίσεις επικοινωνίας.</li>
          </ol>
        </Section>
      )}

      <div className="kpis">
        <Stat label="Έσοδα μήνα" value={formatMoney(m.income, cur)} sub={`${m.count} κινήσεις`} />
        <Stat label="Έξοδα μήνα" value={formatMoney(m.expense, cur)} />
        <Stat label="Αποτέλεσμα μήνα" value={formatMoney(m.net, cur)} tone={m.net < 0 ? 'neg' : m.net > 0 ? 'pos' : null} sub={m.marginPct !== null ? `Περιθώριο ${formatPercent(m.marginPct)}` : 'Χωρίς έσοδα'} />
        <Stat label="Από αρχή έτους" value={formatMoney(ytd.net, cur)} tone={ytd.net < 0 ? 'neg' : null} sub={`Έσοδα ${formatMoney(ytd.income, cur, { compact: true })}`} />
        <Stat label="Ανοιχτές συμφωνίες" value={pipeline.count} sub={pipeline.count ? `Εκτ. κέρδος ${formatMoney(pipeline.profit, cur)}` : 'Καμία'} />
        <Stat label="Ενεργές ευκαιρίες" value={activeOpps.length} sub={topOpp ? `Κορυφαία: ${formatNumber(topOpp.s, 0)}/100` : '—'} />
      </div>
      {(m.unconverted > 0 || ytd.unconverted > 0 || pipeline.unconverted > 0) && (
        <p className="footnote warn-note"><Icon name="alert" size={15} /> Ορισμένα ποσά σε ξένο νόμισμα δεν μετρήθηκαν γιατί λείπει ισοτιμία. <a href="#/settings">Ορίστε ισοτιμίες</a>.</p>
      )}

      <div className="grid-2">
        <Section title="Προτεραιότητες" action={<Button size="sm" variant="plain" icon="plus" onClick={() => setPriorityForm('new')}>Νέα</Button>}>
          <PriorityList items={priorities} onEdit={setPriorityForm} />
        </Section>

        <Section title="Αποφάσεις σε εκκρεμότητα" action={<Button size="sm" variant="plain" icon="plus" onClick={() => setDecisionForm('new')}>Νέα</Button>}>
          {pending.length === 0 ? (
            <Empty title="Καμία εκκρεμής απόφαση" text="Καταγράψτε αποφάσεις που πρέπει να πάρετε, με πλαίσιο και επιλογές." />
          ) : (
            <ul className="list">
              {pending.map((d) => (
                <li key={d.id} className="row">
                  <button className="row-main" onClick={() => setDecisionForm(d)}>
                    <span className="row-title">{d.title}</span>
                    <span className="row-sub">{d.dueDate ? <span className={d.dueDate < today ? 'tone-neg' : ''}>Προθεσμία {relativeDay(d.dueDate, today)}</span> : 'Χωρίς προθεσμία'}</span>
                  </button>
                  <Button size="sm" onClick={() => setDeciding(d)}>Απόφαση</Button>
                </li>
              ))}
            </ul>
          )}
          {decisions.some((d) => d.status === 'decided') && (
            <details className="disclosure">
              <summary>Ημερολόγιο αποφάσεων ({decisions.filter((d) => d.status === 'decided').length})</summary>
              <ul className="list">
                {decisions.filter((d) => d.status === 'decided').sort((a, b) => (b.decidedAt ?? '').localeCompare(a.decidedAt ?? '')).map((d) => (
                  <li key={d.id} className="row">
                    <button className="row-main" onClick={() => setDecisionForm(d)}>
                      <span className="row-title">{d.title}</span>
                      <span className="row-sub">{d.outcome || '—'} · {d.decidedAt ? formatDate(d.decidedAt.slice(0, 10)) : ''}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Section>

        <Section title="Υπενθυμίσεις επικοινωνίας" action={<a className="link-sm" href="#/contacts">Όλες οι επαφές</a>}>
          {dueFollowups.length === 0 && upcoming.length === 0 ? (
            <Empty title="Τίποτα για σήμερα" text="Οι υπενθυμίσεις ορίζονται από την καρτέλα κάθε επαφής." />
          ) : (
            <ul className="list">
              {[...dueFollowups, ...upcoming].map((f) => {
                const c = store.get('contacts', f.contactId);
                return (
                  <li key={f.id} className="row">
                    <button
                      className="check"
                      aria-label="Ολοκληρώθηκε"
                      onClick={() => store.update('followups', f.id, { done: true, doneAt: new Date().toISOString() }).then(() => toast('Ολοκληρώθηκε'), toastError)}
                    >
                      <Icon name="circle" />
                    </button>
                    <a className="row-main" href={`#/contacts/${f.contactId}`}>
                      <span className="row-title">{f.note || 'Επικοινωνία'}</span>
                      <span className="row-sub">{c?.name ?? '—'} · <span className={f.dueDate < today ? 'tone-neg' : f.dueDate === today ? 'tone-warn' : ''}>{relativeDay(f.dueDate, today)}</span></span>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <Section title="Πρόσφατη δραστηριότητα">
          {activity.length === 0 ? (
            <Empty title="Καμία δραστηριότητα ακόμη" />
          ) : (
            <ul className="list compact">
              {activity.slice(0, 8).map((a) => (
                <li key={a.id} className="row">
                  <div className="row-main static">
                    <span className="row-title">{a.label || COLLECTION_LABEL[a.collection]}</span>
                    <span className="row-sub">{ACTION_LABEL[a.action]} · {COLLECTION_LABEL[a.collection]} · {formatDateTime(a.at)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <PriorityForm item={priorityForm} onClose={() => setPriorityForm(null)} />
      <DecisionForm item={decisionForm} onClose={() => setDecisionForm(null)} />
      <DecideSheet item={deciding} onClose={() => setDeciding(null)} />
    </div>
  );
}

function PriorityList({ items, onEdit }: { items: Priority[]; onEdit: (p: Priority) => void }) {
  const [showDone, setShowDone] = useState(false);
  const order: PriorityHorizon[] = ['today', 'week', 'month'];
  const open = items.filter((p) => !p.done).sort((a, b) => order.indexOf(a.horizon) - order.indexOf(b.horizon) || a.createdAt.localeCompare(b.createdAt));
  const done = items.filter((p) => p.done);
  if (!items.length) return <Empty title="Καμία προτεραιότητα" text="Τι πρέπει να προχωρήσει σήμερα, αυτή την εβδομάδα, αυτόν τον μήνα;" />;
  const row = (p: Priority) => (
    <li key={p.id} className={`row ${p.done ? 'is-done' : ''}`}>
      <button className="check" aria-label={p.done ? 'Επαναφορά' : 'Ολοκληρώθηκε'} aria-pressed={p.done} onClick={() => store.update('priorities', p.id, { done: !p.done }).catch(toastError)}>
        <Icon name={p.done ? 'checkCircle' : 'circle'} />
      </button>
      <button className="row-main" onClick={() => onEdit(p)}>
        <span className="row-title">{p.title}</span>
        {p.notes && <span className="row-sub">{p.notes}</span>}
      </button>
      <Badge tone={p.horizon === 'today' ? 'accent' : 'neutral'}>{HORIZON[p.horizon]}</Badge>
    </li>
  );
  return (
    <>
      {open.length ? <ul className="list">{open.map(row)}</ul> : <p className="muted pad">Όλες οι προτεραιότητες ολοκληρώθηκαν.</p>}
      {done.length > 0 && (
        <>
          <button className="link-sm pad" onClick={() => setShowDone(!showDone)}>{showDone ? 'Απόκρυψη' : 'Εμφάνιση'} ολοκληρωμένων ({done.length})</button>
          {showDone && <ul className="list">{done.map(row)}</ul>}
        </>
      )}
    </>
  );
}

function PriorityForm({ item, onClose }: { item: Priority | 'new' | null; onClose: () => void }) {
  const editing = item && item !== 'new' ? item : null;
  return item ? <PriorityFormInner key={editing?.id ?? 'new'} editing={editing} onClose={onClose} /> : null;
}

function PriorityFormInner({ editing, onClose }: { editing: Priority | null; onClose: () => void }) {
  const f = useForm({ title: editing?.title ?? '', horizon: editing?.horizon ?? ('week' as PriorityHorizon), notes: editing?.notes ?? '', done: editing?.done ?? false });
  const save = async () => (await saveRecord('priorities', editing?.id ?? null, f.values, f.setErrors)) && onClose();
  return (
    <Sheet open onClose={onClose} title={editing ? 'Προτεραιότητα' : 'Νέα προτεραιότητα'} footer={
      <>
        {editing && <Button variant="danger" icon="trash" aria-label="Διαγραφή" onClick={async () => (await deleteRecord('priorities', editing.id, editing.title)) && onClose()} />}
        <span className="spacer" />
        <Button onClick={onClose}>Άκυρο</Button>
        <Button variant="primary" onClick={save}>Αποθήκευση</Button>
      </>
    }>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextInput label="Τίτλος" required value={f.values.title} onChange={(v) => f.set('title', v)} error={f.errors.title} />
        <div className="field">
          <span className="field-label">Ορίζοντας</span>
          <Segmented label="Ορίζοντας" value={f.values.horizon} onChange={(v) => f.set('horizon', v)} options={(['today', 'week', 'month'] as const).map((h) => ({ value: h, label: HORIZON[h] }))} />
        </div>
        <TextArea label="Σημειώσεις" value={f.values.notes} onChange={(v) => f.set('notes', v)} />
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

function DecisionForm({ item, onClose }: { item: Decision | 'new' | null; onClose: () => void }) {
  const editing = item && item !== 'new' ? item : null;
  return item ? <DecisionFormInner key={editing?.id ?? 'new'} editing={editing} onClose={onClose} /> : null;
}

function DecisionFormInner({ editing, onClose }: { editing: Decision | null; onClose: () => void }) {
  const f = useForm({
    title: editing?.title ?? '', context: editing?.context ?? '', options: editing?.options ?? '', status: editing?.status ?? 'pending',
    dueDate: editing?.dueDate ?? '', outcome: editing?.outcome ?? '', decidedAt: editing?.decidedAt ?? null,
  });
  const save = async () => (await saveRecord('decisions', editing?.id ?? null, f.values, f.setErrors)) && onClose();
  return (
    <Sheet open onClose={onClose} title={editing ? 'Απόφαση' : 'Νέα απόφαση'} footer={
      <>
        {editing && <Button variant="danger" icon="trash" aria-label="Διαγραφή" onClick={async () => (await deleteRecord('decisions', editing.id, editing.title)) && onClose()} />}
        <span className="spacer" />
        <Button onClick={onClose}>Άκυρο</Button>
        <Button variant="primary" onClick={save}>Αποθήκευση</Button>
      </>
    }>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextInput label="Τι πρέπει να αποφασιστεί" required value={f.values.title} onChange={(v) => f.set('title', v)} error={f.errors.title} />
        <TextArea label="Πλαίσιο" value={f.values.context} onChange={(v) => f.set('context', v)} placeholder="Γιατί τίθεται τώρα, τι διακυβεύεται" />
        <TextArea label="Επιλογές" value={f.values.options} onChange={(v) => f.set('options', v)} placeholder="Α) … Β) … Γ) …" />
        <DateInput label="Προθεσμία" value={f.values.dueDate ?? ''} onChange={(v) => f.set('dueDate', v)} error={f.errors.dueDate} />
        {editing?.status === 'decided' && <TextArea label="Τελική απόφαση" value={f.values.outcome} onChange={(v) => f.set('outcome', v)} />}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

function DecideSheet({ item, onClose }: { item: Decision | null; onClose: () => void }) {
  const [outcome, setOutcome] = useState('');
  if (!item) return null;
  const save = async () => {
    if (!outcome.trim()) return toast('Γράψτε την απόφαση', 'error');
    const ok = await saveRecord('decisions', item.id, { status: 'decided', outcome, decidedAt: new Date().toISOString() }, () => undefined);
    if (ok) {
      setOutcome('');
      onClose();
    }
  };
  return (
    <Sheet open onClose={onClose} title="Καταγραφή απόφασης" footer={<><Button onClick={onClose}>Άκυρο</Button><Button variant="primary" onClick={save}>Καταγραφή</Button></>}>
      <p className="muted">{item.title}</p>
      {item.options && <p className="pre">{item.options}</p>}
      <TextArea label="Τι αποφασίστηκε και γιατί" rows={4} value={outcome} onChange={setOutcome} />
    </Sheet>
  );
}
