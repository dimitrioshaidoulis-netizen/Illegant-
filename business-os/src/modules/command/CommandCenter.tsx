import { useMemo, useState } from 'react';
import { useCollection, useForm, useSettings, useStoreVersion } from '../../app/hooks';
import { deleteRecord, saveRecord } from '../../app/actions';
import { store } from '../../core/store';
import { formatMoney, formatNumber, formatPercent, sumMoney, toBase } from '../../core/money';
import { addDays, formatDateTime, relativeDay, todayIso } from '../../core/util';
import { periodTotals } from '../../finance/ledger';
import { dealMetrics } from '../../finance/deal';
import { opportunityScore } from '../../finance/scoring';
import type { Decision, Priority, PriorityHorizon, Task, WeeklyReview } from '../../core/types';
import { focusLines, taskBuckets, weekStart } from '../../execution/progress';
import { DecideSheet, DecisionForm, DecisionReviewSheet, ReviewSheet, TaskForm } from '../execution/forms';
import { QuickAddTask, TaskRow } from '../execution/shared';
import { DecisionList } from '../execution/ExecutionPage';
import { Badge, Button, Empty, PageHeader, Section, Segmented, Sheet, Stat, TextArea, TextInput, toast, toastError } from '../../ui/primitives';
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
  const [reviewing, setReviewing] = useState<Decision | null>(null);
  const [taskEdit, setTaskEdit] = useState<Task | null>(null);
  const [review, setReview] = useState<{ week: string; r: WeeklyReview | null } | null>(null);
  const tasks = useCollection('tasks');
  const reviews = useCollection('reviews');
  const tb = useMemo(() => taskBuckets(tasks, today), [tasks, today]);
  const focusTasks = [...tb.overdue, ...tb.today, ...tb.doing];
  const dueReviews = decisions.filter((d) => d.status === 'decided' && !!d.reviewAt && d.reviewAt <= today);
  const thisWeek = weekStart(today);
  const lastWeek = weekStart(addDays(thisWeek, -7));
  const currentReview = reviews.find((r) => r.weekStart === thisWeek);
  // Nudge for last week only if the user has started doing reviews and skipped it.
  const lastReviewMissing = !currentReview && reviews.length > 0 && !reviews.some((r) => r.weekStart === lastWeek);

  const isEmpty = txs.length + deals.length + opps.length + contacts.length + priorities.length + decisions.length + tasks.length === 0;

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

        <Section title="Αποφάσεις" action={<Button size="sm" variant="plain" icon="plus" onClick={() => setDecisionForm('new')}>Νέα</Button>} footnote={<a href="#/execution/decisions">Ημερολόγιο αποφάσεων →</a>}>
          {pending.length + dueReviews.length === 0 ? (
            <Empty title="Καμία εκκρεμής απόφαση" text="Καταγράψτε αποφάσεις με πλαίσιο, επιλογές και αναμενόμενο αποτέλεσμα." action={<Button size="sm" icon="plus" onClick={() => setDecisionForm('new')}>Νέα απόφαση</Button>} />
          ) : (
            <DecisionList items={[...pending, ...dueReviews]} onOpen={setDecisionForm} onDecide={setDeciding} onReview={setReviewing} />
          )}
        </Section>

        <Section title="Εργασίες" action={<a className="link-sm" href="#/execution/tasks">Όλες</a>}>
          <div className="card">
            <QuickAddTask dueDate={today} placeholder="Εργασία για σήμερα…" />
            {focusTasks.length === 0 ? <p className="muted pad">{tasks.length ? 'Τίποτα εκπρόθεσμο ή για σήμερα.' : 'Γράψτε μια εργασία και πατήστε Enter.'}</p> : (
              <ul className="list">{focusTasks.slice(0, 7).map((t) => <TaskRow key={t.id} t={t} onOpen={() => setTaskEdit(t)} />)}</ul>
            )}
            {focusTasks.length > 7 && <a className="link-sm pad" href="#/execution/tasks">+{focusTasks.length - 7} ακόμη</a>}
          </div>
        </Section>

        <Section title="Εβδομαδιαία ανασκόπηση" action={<a className="link-sm" href="#/execution/reviews">Ιστορικό</a>}>
          <div className="card review-card">
            <div>
              <p className="row-title">{currentReview ? 'Ολοκληρώθηκε για αυτή την εβδομάδα' : lastReviewMissing ? 'Η προηγούμενη εβδομάδα δεν έχει ανασκόπηση' : 'Η ανασκόπηση αυτής της εβδομάδας εκκρεμεί'}</p>
              <p className="muted small">{currentReview ? '★'.repeat(currentReview.rating) + (focusLines(currentReview.nextFocus)[0] ? ` · ${focusLines(currentReview.nextFocus)[0].slice(0, 50)}` : '') : 'Τα γεγονότα της εβδομάδας συμπληρώνονται αυτόματα.'}</p>
            </div>
            <Button variant={currentReview ? 'secondary' : 'primary'} onClick={() => setReview(currentReview ? { week: thisWeek, r: currentReview } : { week: lastReviewMissing ? lastWeek : thisWeek, r: null })}>{currentReview ? 'Προβολή' : 'Έναρξη'}</Button>
          </div>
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
      {decisionForm && <DecisionForm editing={decisionForm === 'new' ? null : decisionForm} onClose={() => setDecisionForm(null)} />}
      {deciding && <DecideSheet item={deciding} onClose={() => setDeciding(null)} />}
      {reviewing && <DecisionReviewSheet item={reviewing} onClose={() => setReviewing(null)} />}
      {taskEdit && <TaskForm editing={taskEdit} onClose={() => setTaskEdit(null)} />}
      {review && <ReviewSheet weekStartIso={review.week} editing={review.r} onClose={() => setReview(null)} />}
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

