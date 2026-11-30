import { useMemo, useState } from 'react';
import { useCollection, useForm, useSettings } from '../../app/hooks';
import { deleteRecord, numStr, saveRecord } from '../../app/actions';
import { store } from '../../core/store';
import { countReferrers } from '../../core/references';
import { formatMoney, formatNumber } from '../../core/money';
import { addDays, formatDate, todayIso } from '../../core/util';
import type { Decision, Milestone, Objective, ObjectiveStatus, Priority3, Project, ProjectStatus, Rating, Task, TaskStatus, WeeklyReview } from '../../core/types';
import { FACT_LABELS, MONEY_FACTS, focusLines, weekEnd, weekFacts } from '../../execution/progress';
import { Button, CurrencySelect, DateInput, KV, NumberInput, RatingInput, Segmented, Select, Sheet, TextArea, TextInput, toast, toastError } from '../../ui/primitives';
import { OBJECTIVE_STATUS, PRIORITY, PROJECT_STATUS, TASK_STATUS } from '../../ui/labels';

const enumOpts = <T extends string>(m: Record<T, string>) => (Object.keys(m) as T[]).map((value) => ({ value, label: m[value] }));

function Foot({ onClose, onSave, del, saveLabel = 'Αποθήκευση' }: { onClose: () => void; onSave: () => void; del?: React.ReactNode; saveLabel?: string }) {
  return (
    <>
      {del}
      <span className="spacer" />
      <Button onClick={onClose}>Άκυρο</Button>
      <Button variant="primary" onClick={onSave}>{saveLabel}</Button>
    </>
  );
}

/* ---------------- Task ---------------- */

export function TaskForm({ editing, onClose, preset }: { editing: Task | null; onClose: () => void; preset?: Partial<Task> }) {
  const projects = useCollection('projects');
  const src = editing ?? preset;
  const f = useForm({
    title: src?.title ?? '', projectId: src?.projectId ?? '', status: src?.status ?? ('todo' as TaskStatus), priority: src?.priority ?? ('normal' as Priority3),
    dueDate: src?.dueDate ?? '', notes: src?.notes ?? '', doneAt: src?.doneAt ?? null,
  });
  const v = f.values;
  const save = async () => {
    // doneAt follows the status: set when first marked done, cleared when reopened.
    const doneAt = v.status === 'done' ? v.doneAt ?? new Date().toISOString() : null;
    if (await saveRecord('tasks', editing?.id ?? null, { ...v, doneAt }, f.setErrors)) onClose();
  };
  const today = todayIso();
  const open = projects.filter((p) => p.status !== 'done' && p.status !== 'cancelled' || p.id === v.projectId);
  return (
    <Sheet open onClose={onClose} title={editing ? 'Εργασία' : 'Νέα εργασία'} footer={<Foot onClose={onClose} onSave={save} del={editing && <Button variant="danger" icon="trash" aria-label="Διαγραφή" onClick={async () => (await deleteRecord('tasks', editing.id, editing.title)) && onClose()} />} />}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextInput label="Εργασία" required value={v.title} onChange={(x) => f.set('title', x)} error={f.errors.title} />
        <Segmented label="Κατάσταση" value={v.status} onChange={(x) => f.set('status', x)} options={enumOpts(TASK_STATUS)} />
        <div className="form-row">
          <DateInput label="Προθεσμία" value={v.dueDate ?? ''} onChange={(x) => f.set('dueDate', x)} error={f.errors.dueDate} />
          <Select label="Προτεραιότητα" value={v.priority} onChange={(x) => f.set('priority', x)} options={enumOpts(PRIORITY)} />
        </div>
        <div className="chips">
          {([['Σήμερα', 0], ['Αύριο', 1], ['Σε 1 εβδομάδα', 7]] as const).map(([l, d]) => (
            <button type="button" key={l} className={`chip ${v.dueDate === addDays(today, d) ? 'on' : ''}`} onClick={() => f.set('dueDate', addDays(today, d))}>{l}</button>
          ))}
          {v.dueDate && <button type="button" className="chip" onClick={() => f.set('dueDate', '')}>Χωρίς προθεσμία</button>}
        </div>
        <Select label="Έργο" value={v.projectId ?? ''} onChange={(x) => f.set('projectId', x)} options={[{ value: '', label: '— (ανεξάρτητη εργασία)' }, ...open.map((p) => ({ value: p.id, label: p.title }))]} />
        <TextArea label="Σημειώσεις" value={v.notes} onChange={(x) => f.set('notes', x)} />
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

/* ---------------- Project ---------------- */

export function ProjectForm({ editing, onClose, onSaved, preset }: { editing: Project | null; onClose: () => void; onSaved?: (p: Project) => void; preset?: Partial<Project> }) {
  const objectives = useCollection('objectives');
  const opps = useCollection('opportunities');
  const settings = useSettings();
  const src = editing ?? preset;
  const f = useForm({
    title: src?.title ?? '', description: src?.description ?? '', status: src?.status ?? ('planned' as ProjectStatus), priority: src?.priority ?? ('normal' as Priority3),
    objectiveId: src?.objectiveId ?? '', opportunityId: src?.opportunityId ?? '', startDate: src?.startDate ?? todayIso(), dueDate: src?.dueDate ?? '',
    budget: numStr(src?.budget), currency: src?.currency ?? settings.baseCurrency, tags: (src?.tags ?? []).join(', '),
  });
  const v = f.values;
  const save = async () => {
    if (v.startDate && v.dueDate && v.dueDate < v.startDate) return f.setErrors({ dueDate: 'Η προθεσμία είναι πριν από την έναρξη.' });
    const r = await saveRecord('projects', editing?.id ?? null, v, f.setErrors);
    if (r) {
      onSaved?.(r);
      onClose();
    }
  };
  const del = editing && (
    <Button variant="danger" icon="trash" aria-label="Διαγραφή" onClick={async () => {
      const nt = store.list('tasks').filter((t) => t.projectId === editing.id).length;
      const nm = store.list('milestones').filter((m) => m.projectId === editing.id).length;
      if (await deleteRecord('projects', editing.id, editing.title, `Θα διαγραφούν και ${nt} εργασίες και ${nm} ορόσημα του έργου. Κινήσεις και αποφάσεις παραμένουν χωρίς σύνδεση.`)) { onClose(); location.hash = '#/execution/projects'; }
    }} />
  );
  return (
    <Sheet open wide onClose={onClose} title={editing ? 'Επεξεργασία έργου' : 'Νέο έργο'} footer={<Foot onClose={onClose} onSave={save} del={del} />}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextInput label="Έργο" required value={v.title} onChange={(x) => f.set('title', x)} error={f.errors.title} placeholder="π.χ. Άνοιγμα e-shop" />
        <div className="form-row">
          <Select label="Κατάσταση" value={v.status} onChange={(x) => f.set('status', x)} options={enumOpts(PROJECT_STATUS)} />
          <Select label="Προτεραιότητα" value={v.priority} onChange={(x) => f.set('priority', x)} options={enumOpts(PRIORITY)} />
        </div>
        <div className="form-row">
          <DateInput label="Έναρξη" value={v.startDate ?? ''} onChange={(x) => f.set('startDate', x)} error={f.errors.startDate} />
          <DateInput label="Προθεσμία" value={v.dueDate ?? ''} onChange={(x) => f.set('dueDate', x)} error={f.errors.dueDate} />
        </div>
        <TextArea label="Περιγραφή" rows={3} value={v.description} onChange={(x) => f.set('description', x)} placeholder="Σκοπός, παραδοτέα, τι σημαίνει «ολοκληρώθηκε»" />
        <div className="form-row">
          <NumberInput label="Προϋπολογισμός" value={v.budget} onChange={(x) => f.set('budget', x)} error={f.errors.budget} placeholder="προαιρετικό" hint="Τα έξοδα που συνδέετε με το έργο μετρούν έναντι αυτού." />
          <CurrencySelect value={v.currency} onChange={(x) => f.set('currency', x)} />
        </div>
        <div className="form-row">
          <Select label="Στόχος" value={v.objectiveId ?? ''} onChange={(x) => f.set('objectiveId', x)} options={[{ value: '', label: '—' }, ...objectives.filter((o) => o.status === 'active' || o.id === v.objectiveId).map((o) => ({ value: o.id, label: o.title }))]} />
          <Select label="Από ευκαιρία" value={v.opportunityId ?? ''} onChange={(x) => f.set('opportunityId', x)} options={[{ value: '', label: '—' }, ...opps.map((o) => ({ value: o.id, label: o.title }))]} />
        </div>
        <TextInput label="Ετικέτες" value={v.tags} onChange={(x) => f.set('tags', x)} hint="Χωρίστε με κόμμα" />
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

/* ---------------- Milestone ---------------- */

export function MilestoneForm({ projectId, editing, onClose }: { projectId: string; editing: Milestone | null; onClose: () => void }) {
  const f = useForm({ projectId, title: editing?.title ?? '', dueDate: editing?.dueDate ?? '', done: editing?.done ?? false, doneAt: editing?.doneAt ?? null, notes: editing?.notes ?? '' });
  const v = f.values;
  const save = async () => {
    const doneAt = v.done ? v.doneAt ?? new Date().toISOString() : null;
    if (await saveRecord('milestones', editing?.id ?? null, { ...v, doneAt }, f.setErrors)) onClose();
  };
  return (
    <Sheet open onClose={onClose} title={editing ? 'Ορόσημο' : 'Νέο ορόσημο'} footer={<Foot onClose={onClose} onSave={save} del={editing && <Button variant="danger" icon="trash" aria-label="Διαγραφή" onClick={async () => (await deleteRecord('milestones', editing.id, editing.title)) && onClose()} />} />}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextInput label="Ορόσημο" required value={v.title} onChange={(x) => f.set('title', x)} error={f.errors.title} placeholder="π.χ. Υπογραφή συμβολαίου προμήθειας" />
        <DateInput label="Ημερομηνία" value={v.dueDate ?? ''} onChange={(x) => f.set('dueDate', x)} error={f.errors.dueDate} />
        <label className="check-label"><input type="checkbox" checked={v.done} onChange={(e) => f.set('done', e.target.checked)} /> Επιτεύχθηκε</label>
        <TextArea label="Σημειώσεις" value={v.notes} onChange={(x) => f.set('notes', x)} />
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

/* ---------------- Objective with key results ---------------- */

type KrRow = { label: string; unit: string; start: string; target: string; current: string };

export function ObjectiveForm({ editing, onClose, onSaved }: { editing: Objective | null; onClose: () => void; onSaved?: (o: Objective) => void }) {
  const f = useForm({
    title: editing?.title ?? '', description: editing?.description ?? '', status: editing?.status ?? ('active' as ObjectiveStatus),
    startDate: editing?.startDate ?? todayIso(), targetDate: editing?.targetDate ?? '', tags: (editing?.tags ?? []).join(', '),
    keyResults: (editing?.keyResults ?? []).map((k) => ({ label: k.label, unit: k.unit, start: numStr(k.start), target: numStr(k.target), current: numStr(k.current) })) as KrRow[],
  });
  const v = f.values;
  const setKr = (i: number, patch: Partial<KrRow>) => f.set('keyResults', v.keyResults.map((k, j) => (j === i ? { ...k, ...patch } : k)));
  const save = async () => {
    const r = await saveRecord('objectives', editing?.id ?? null, v, f.setErrors);
    if (r) {
      onSaved?.(r);
      onClose();
    }
  };
  const del = editing && (
    <Button variant="danger" icon="trash" aria-label="Διαγραφή" onClick={async () => {
      const n = countReferrers(store.snapshot().data, 'objectives', editing.id);
      if (await deleteRecord('objectives', editing.id, editing.title, n ? `${n} έργα θα παραμείνουν χωρίς στόχο.` : '')) { onClose(); location.hash = '#/execution/objectives'; }
    }} />
  );
  return (
    <Sheet open wide onClose={onClose} title={editing ? 'Επεξεργασία στόχου' : 'Νέος στόχος'} footer={<Foot onClose={onClose} onSave={save} del={del} />}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextInput label="Στόχος" required value={v.title} onChange={(x) => f.set('title', x)} error={f.errors.title} placeholder="π.χ. Βιώσιμη μηνιαία κερδοφορία μέχρι το καλοκαίρι" />
        <div className="form-row three">
          <Select label="Κατάσταση" value={v.status} onChange={(x) => f.set('status', x)} options={enumOpts(OBJECTIVE_STATUS)} />
          <DateInput label="Έναρξη" value={v.startDate ?? ''} onChange={(x) => f.set('startDate', x)} />
          <DateInput label="Ορίζοντας" value={v.targetDate ?? ''} onChange={(x) => f.set('targetDate', x)} />
        </div>
        <TextArea label="Περιγραφή" value={v.description} onChange={(x) => f.set('description', x)} placeholder="Γιατί έχει σημασία" />
        <fieldset className="fieldset">
          <legend>Μετρήσιμα αποτελέσματα</legend>
          <p className="field-hint">Η πρόοδος κάθε μέτρησης = (τρέχουσα − αφετηρία) ÷ (στόχος − αφετηρία). Λειτουργεί και για μειώσεις (π.χ. κόστος 1.000 → 600).</p>
          {v.keyResults.map((k, i) => (
            <div key={i} className="kr-edit">
              <div className="form-row kr-head">
                <TextInput label={`Μέτρηση ${i + 1}`} value={k.label} onChange={(x) => setKr(i, { label: x })} error={f.errors[`keyResults.${i}.label`]} placeholder="π.χ. Μηνιαίο καθαρό κέρδος" />
                <TextInput label="Μονάδα" value={k.unit} onChange={(x) => setKr(i, { unit: x })} placeholder="€, πελάτες, %" />
              </div>
              <div className="form-row three">
                <NumberInput label="Αφετηρία" value={k.start} onChange={(x) => setKr(i, { start: x })} error={f.errors[`keyResults.${i}.start`]} />
                <NumberInput label="Στόχος" value={k.target} onChange={(x) => setKr(i, { target: x })} error={f.errors[`keyResults.${i}.target`]} />
                <NumberInput label="Τρέχουσα" value={k.current} onChange={(x) => setKr(i, { current: x })} error={f.errors[`keyResults.${i}.current`]} />
              </div>
              <Button size="sm" variant="plain" icon="trash" onClick={() => f.set('keyResults', v.keyResults.filter((_, j) => j !== i))}>Αφαίρεση μέτρησης</Button>
            </div>
          ))}
          <Button size="sm" variant="plain" icon="plus" onClick={() => f.set('keyResults', [...v.keyResults, { label: '', unit: '', start: '0', target: '', current: '0' }])}>Μέτρηση</Button>
        </fieldset>
        <TextInput label="Ετικέτες" value={v.tags} onChange={(x) => f.set('tags', x)} hint="Χωρίστε με κόμμα" />
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

/* ---------------- Decision journal ---------------- */

export function DecisionForm({ editing, onClose, preset }: { editing: Decision | null; onClose: () => void; preset?: Partial<Decision> }) {
  const projects = useCollection('projects');
  const deals = useCollection('deals');
  const src = editing ?? preset;
  const f = useForm({
    title: src?.title ?? '', context: src?.context ?? '', options: src?.options ?? '', status: src?.status ?? 'pending', dueDate: src?.dueDate ?? '',
    expected: src?.expected ?? '', outcome: src?.outcome ?? '', decidedAt: src?.decidedAt ?? null, reviewAt: src?.reviewAt ?? '', review: src?.review ?? '',
    projectId: src?.projectId ?? '', dealId: src?.dealId ?? '',
  });
  const v = f.values;
  const decided = editing?.status === 'decided';
  const save = async () => (await saveRecord('decisions', editing?.id ?? null, v, f.setErrors)) && onClose();
  return (
    <Sheet open wide onClose={onClose} title={editing ? 'Απόφαση' : 'Νέα απόφαση'} footer={<Foot onClose={onClose} onSave={save} del={editing && <Button variant="danger" icon="trash" aria-label="Διαγραφή" onClick={async () => (await deleteRecord('decisions', editing.id, editing.title)) && onClose()} />} />}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextInput label="Τι πρέπει να αποφασιστεί" required value={v.title} onChange={(x) => f.set('title', x)} error={f.errors.title} />
        <TextArea label="Πλαίσιο" value={v.context} onChange={(x) => f.set('context', x)} placeholder="Γιατί τίθεται τώρα, τι διακυβεύεται" />
        <TextArea label="Επιλογές" value={v.options} onChange={(x) => f.set('options', x)} placeholder="Α) … Β) … Γ) …" />
        <TextArea label="Αναμενόμενο αποτέλεσμα" value={v.expected} onChange={(x) => f.set('expected', x)} placeholder="Τι περιμένετε να συμβεί — γραμμένο πριν μάθετε την έκβαση" />
        <div className="form-row">
          <DateInput label="Προθεσμία απόφασης" value={v.dueDate ?? ''} onChange={(x) => f.set('dueDate', x)} error={f.errors.dueDate} />
          <DateInput label="Επανεξέταση" value={v.reviewAt ?? ''} onChange={(x) => f.set('reviewAt', x)} error={f.errors.reviewAt} />
        </div>
        <div className="form-row">
          <Select label="Έργο" value={v.projectId ?? ''} onChange={(x) => f.set('projectId', x)} options={[{ value: '', label: '—' }, ...projects.map((p) => ({ value: p.id, label: p.title }))]} />
          <Select label="Συμφωνία" value={v.dealId ?? ''} onChange={(x) => f.set('dealId', x)} options={[{ value: '', label: '—' }, ...deals.map((d) => ({ value: d.id, label: d.title }))]} />
        </div>
        {decided && <TextArea label="Τελική απόφαση" value={v.outcome} onChange={(x) => f.set('outcome', x)} />}
        {decided && <TextArea label="Τι έγινε τελικά / διδάγματα" value={v.review} onChange={(x) => f.set('review', x)} />}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

/** Records the decision taken, and when to look back at it. */
export function DecideSheet({ item, onClose }: { item: Decision; onClose: () => void }) {
  const [outcome, setOutcome] = useState('');
  const [reviewAt, setReviewAt] = useState(item.reviewAt ?? addDays(todayIso(), 90));
  const save = async () => {
    if (!outcome.trim()) return toast('Γράψτε την απόφαση', 'error');
    const ok = await saveRecord('decisions', item.id, { status: 'decided', outcome, decidedAt: new Date().toISOString(), reviewAt: reviewAt || null }, () => undefined);
    if (ok) onClose();
  };
  return (
    <Sheet open onClose={onClose} title="Καταγραφή απόφασης" footer={<Foot onClose={onClose} onSave={save} saveLabel="Καταγραφή" />}>
      <p className="muted">{item.title}</p>
      {item.options && <p className="pre">{item.options}</p>}
      <TextArea label="Τι αποφασίστηκε και γιατί" rows={4} value={outcome} onChange={setOutcome} />
      <DateInput label="Επανεξέταση στις" value={reviewAt} onChange={setReviewAt} hint="Πότε θα κοιτάξετε πίσω για να συγκρίνετε αποτέλεσμα και προσδοκία." />
      <div className="chips">
        {([['1 μήνας', 30], ['3 μήνες', 90], ['6 μήνες', 182]] as const).map(([l, d]) => (
          <button type="button" key={l} className={`chip ${reviewAt === addDays(todayIso(), d) ? 'on' : ''}`} onClick={() => setReviewAt(addDays(todayIso(), d))}>{l}</button>
        ))}
        {reviewAt && <button type="button" className="chip" onClick={() => setReviewAt('')}>Χωρίς επανεξέταση</button>}
      </div>
    </Sheet>
  );
}

/** Look back at a decision: expected vs actual. */
export function DecisionReviewSheet({ item, onClose }: { item: Decision; onClose: () => void }) {
  const [review, setReview] = useState(item.review);
  const save = async () => {
    if (!review.trim()) return toast('Γράψτε τι έγινε τελικά', 'error');
    // Saving the review closes it: reviewAt is cleared so it stops appearing as due.
    if (await saveRecord('decisions', item.id, { review, reviewAt: null }, () => undefined)) onClose();
  };
  return (
    <Sheet open wide onClose={onClose} title="Επανεξέταση απόφασης" footer={<Foot onClose={onClose} onSave={save} saveLabel="Ολοκλήρωση επανεξέτασης" />}>
      <h3 className="sheet-sub">{item.title}</h3>
      <div className="kv-list">
        <KV k="Αποφασίστηκε" v={item.decidedAt ? formatDate(item.decidedAt.slice(0, 10)) : '—'} />
      </div>
      <div className="compare-2">
        <div><span className="field-label">Αναμενόμενο</span><p className="pre">{item.expected || <span className="muted">Δεν είχε καταγραφεί.</span>}</p></div>
        <div><span className="field-label">Απόφαση</span><p className="pre">{item.outcome || '—'}</p></div>
      </div>
      <TextArea label="Τι έγινε τελικά — και τι μαθαίνω" rows={5} value={review} onChange={setReview} />
    </Sheet>
  );
}

/* ---------------- Weekly review ---------------- */

export function ReviewSheet({ weekStartIso, editing, onClose }: { weekStartIso: string; editing: WeeklyReview | null; onClose: () => void }) {
  const settings = useSettings();
  const facts = useMemo(
    () => editing?.facts ?? weekFacts(store.snapshot().data, weekStartIso, { baseCurrency: settings.baseCurrency, rates: settings.fxRates }),
    [editing, weekStartIso, settings],
  );
  const f = useForm({
    weekStart: weekStartIso, rating: editing?.rating ?? (3 as Rating), wins: editing?.wins ?? '', challenges: editing?.challenges ?? '',
    lessons: editing?.lessons ?? '', nextFocus: editing?.nextFocus ?? '', facts,
  });
  const v = f.values;
  const [makePriorities, setMakePriorities] = useState(!editing);
  const lines = focusLines(v.nextFocus);
  const save = async () => {
    const r = await saveRecord('reviews', editing?.id ?? null, v, f.setErrors);
    if (!r) return;
    if (makePriorities && lines.length) {
      try {
        for (const title of lines) await store.create('priorities', { title: title.slice(0, 200), horizon: 'week', notes: `Από την ανασκόπηση εβδομάδας ${formatDate(weekStartIso)}`, done: false });
        toast(`Δημιουργήθηκαν ${lines.length} προτεραιότητες εβδομάδας`);
      } catch (e) {
        toastError(e);
      }
    }
    onClose();
  };
  const del = editing && <Button variant="danger" icon="trash" aria-label="Διαγραφή" onClick={async () => (await deleteRecord('reviews', editing.id, `Ανασκόπηση ${formatDate(editing.weekStart)}`)) && onClose()} />;
  return (
    <Sheet open wide onClose={onClose} title={`Ανασκόπηση εβδομάδας ${formatDate(weekStartIso, { short: true })} – ${formatDate(weekEnd(weekStartIso), { short: true })}`} footer={<Foot onClose={onClose} onSave={save} del={del} />}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div>
          <span className="field-label">1 · Τα γεγονότα της εβδομάδας</span>
          <p className="field-hint">{editing ? 'Στιγμιότυπο από την ημέρα που αποθηκεύτηκε η ανασκόπηση.' : 'Υπολογίζονται αυτόματα από τα δεδομένα σας και αποθηκεύονται μαζί με την ανασκόπηση.'}</p>
          <div className="kv-list facts">
            {Object.entries(FACT_LABELS).filter(([k]) => k in facts && (k !== 'unconverted' || facts[k] > 0)).map(([k, label]) => (
              <KV key={k} k={label} v={MONEY_FACTS.has(k) ? formatMoney(facts[k], settings.baseCurrency) : formatNumber(facts[k], 0)} tone={k === 'net' && facts[k] < 0 ? 'neg' : k === 'tasksOpenOverdue' && facts[k] > 0 ? 'neg' : null} />
            ))}
          </div>
        </div>
        <span className="field-label">2 · Αποτίμηση</span>
        <RatingInput label="Πώς πήγε η εβδομάδα" low="Άσχημα" high="Εξαιρετικά" value={v.rating} onChange={(x) => f.set('rating', x as Rating)} />
        <TextArea label="Τι πήγε καλά" value={v.wins} onChange={(x) => f.set('wins', x)} />
        <TextArea label="Τι δυσκόλεψε" value={v.challenges} onChange={(x) => f.set('challenges', x)} />
        <TextArea label="Τι μαθαίνω" value={v.lessons} onChange={(x) => f.set('lessons', x)} />
        <span className="field-label">3 · Επόμενη εβδομάδα</span>
        <TextArea label="Εστίαση επόμενης εβδομάδας" rows={4} value={v.nextFocus} onChange={(x) => f.set('nextFocus', x)} placeholder={'Μία προτεραιότητα ανά γραμμή\n- Κλείσιμο συμφωνίας με …\n- Νέος τιμοκατάλογος'} />
        <label className="check-label">
          <input type="checkbox" checked={makePriorities} onChange={(e) => setMakePriorities(e.target.checked)} />
          Δημιουργία {lines.length ? lines.length : ''} προτεραιοτήτων εβδομάδας στο Κέντρο Ελέγχου (μία ανά γραμμή)
        </label>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
