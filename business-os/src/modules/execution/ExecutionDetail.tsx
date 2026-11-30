import { useState } from 'react';
import { useCollection, useSettings } from '../../app/hooks';
import { numStr } from '../../app/actions';
import { store } from '../../core/store';
import { formatMoney, formatNumber, formatPercent, parseNumber } from '../../core/money';
import { formatDate, relativeDay, todayIso } from '../../core/util';
import type { Decision, Milestone, Objective, Task } from '../../core/types';
import { krProgress, projectSpend, taskBuckets } from '../../execution/progress';
import { Badge, Button, Empty, KV, PageHeader, Section, Stat, toast, toastError } from '../../ui/primitives';
import { Icon } from '../../ui/icons';
import { OBJECTIVE_STATUS, PRIORITY, PROJECT_STATUS } from '../../ui/labels';
import { TransactionForm } from '../finance/TransactionForm';
import { DecideSheet, DecisionForm, DecisionReviewSheet, MilestoneForm, ObjectiveForm, ProjectForm, TaskForm } from './forms';
import { DecisionList, objectiveView, useProjectViews } from './ExecutionPage';
import { HealthBadge, ProgressBar, QuickAddTask, TaskRow } from './shared';

function NotFound({ back }: { back: { href: string; label: string } }) {
  return <div className="page"><PageHeader title="Δεν βρέθηκε" back={back} /><Empty title="Η εγγραφή δεν υπάρχει ή διαγράφηκε." /></div>;
}

/* ---------------- Project ---------------- */

export function ProjectDetail({ id }: { id: string }) {
  const views = useProjectViews();
  const view = views.find((v) => v.p.id === id);
  const tasks = useCollection('tasks').filter((t) => t.projectId === id);
  const milestones = useCollection('milestones').filter((m) => m.projectId === id).sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
  const decisions = useCollection('decisions').filter((d) => d.projectId === id);
  const txs = useCollection('transactions');
  const settings = useSettings();
  const [editing, setEditing] = useState(false);
  const [task, setTask] = useState<Task | null>(null);
  const [milestone, setMilestone] = useState<Milestone | 'new' | null>(null);
  const [expense, setExpense] = useState(false);
  const [decision, setDecision] = useState<Decision | 'new' | null>(null);
  const [deciding, setDeciding] = useState<Decision | null>(null);
  const [reviewing, setReviewing] = useState<Decision | null>(null);
  const [showDone, setShowDone] = useState(false);
  if (!view) return <NotFound back={{ href: '#/execution/projects', label: 'Έργα' }} />;

  const { p, prog, health } = view;
  const today = todayIso();
  const objective = store.get('objectives', p.objectiveId);
  const opp = store.get('opportunities', p.opportunityId);
  const spend = projectSpend(p, txs, { baseCurrency: settings.baseCurrency, rates: settings.fxRates });
  const linkedTx = txs.filter((t) => t.projectId === id).sort((a, b) => b.date.localeCompare(a.date));
  const b = taskBuckets(tasks, today);
  const open = [...b.overdue, ...b.today, ...b.doing, ...b.week, ...b.later, ...b.noDate];

  const toggleMilestone = (m: Milestone) =>
    store.update('milestones', m.id, { done: !m.done, doneAt: m.done ? null : new Date().toISOString() }).then(() => !m.done && toast('Ορόσημο επιτεύχθηκε'), toastError);

  return (
    <div className="page">
      <PageHeader
        back={{ href: '#/execution/projects', label: 'Έργα' }}
        title={p.title}
        subtitle={<>
          <Badge tone={p.status === 'active' ? 'accent' : p.status === 'done' ? 'pos' : 'neutral'}>{PROJECT_STATUS[p.status]}</Badge>
          {p.priority !== 'normal' && <Badge tone={p.priority === 'high' ? 'warn' : 'neutral'}>Προτεραιότητα {PRIORITY[p.priority].toLowerCase()}</Badge>}
          {objective && <a href={`#/execution/objectives/${objective.id}`}>{objective.title}</a>}
          {p.tags.map((t) => <Badge key={t}>{t}</Badge>)}
        </>}
        actions={<Button icon="edit" onClick={() => setEditing(true)}>Επεξεργασία</Button>}
      />

      <div className="kpis kpis-4">
        <Stat label="Πρόοδος" value={prog.progress === null ? '—' : formatPercent(prog.progress, 0)} sub={prog.total ? `${prog.done} / ${prog.total} ${prog.basis === 'tasks' ? 'εργασίες' : 'ορόσημα'}` : 'Χωρίς εργασίες'} />
        <Stat label="Χρονοδιάγραμμα" value={<HealthBadge health={health.health} />} sub={health.expected !== null ? `Αναμενόμενο ${formatPercent(health.expected, 0)}` : p.dueDate ? '' : 'Ορίστε έναρξη & προθεσμία'} />
        <Stat label="Προθεσμία" value={p.dueDate ? formatDate(p.dueDate, { short: true }) : '—'} sub={health.daysLeft !== null ? (health.daysLeft >= 0 ? `σε ${health.daysLeft} ημέρες` : `πριν ${-health.daysLeft} ημέρες`) : undefined} tone={health.health === 'overdue' ? 'neg' : null} />
        <Stat label="Προϋπολογισμός" value={spend.usedPct === null ? formatMoney(spend.spent, p.currency) : formatPercent(spend.usedPct, 0)} sub={p.budget !== null ? `${formatMoney(spend.spent, p.currency)} από ${formatMoney(p.budget, p.currency)}` : 'Δαπάνες έργου'} tone={spend.usedPct !== null && spend.usedPct > 1 ? 'neg' : null} />
      </div>
      <ProgressBar value={prog.progress} expected={health.expected} label="Πρόοδος έργου" />
      {health.health === 'at-risk' && <p className="callout callout-warn"><Icon name="alert" size={16} /> Η πρόοδος ({formatPercent(prog.progress, 0)}) υστερεί πάνω από 20 μονάδες από το αναμενόμενο βάσει χρόνου ({formatPercent(health.expected, 0)}).</p>}

      <div className="grid-2">
        <Section title={`Εργασίες (${open.length} ανοιχτές)`}>
          <div className="card">
            <QuickAddTask projectId={id} placeholder="Νέα εργασία στο έργο…" />
            {open.length > 0 && <ul className="list">{open.map((t) => <TaskRow key={t.id} t={t} showProject={false} onOpen={() => setTask(t)} />)}</ul>}
            {b.done.length > 0 && (
              <>
                <button className="link-sm pad" onClick={() => setShowDone(!showDone)}>{showDone ? 'Απόκρυψη' : 'Εμφάνιση'} ολοκληρωμένων ({b.done.length})</button>
                {showDone && <ul className="list">{b.done.map((t) => <TaskRow key={t.id} t={t} showProject={false} onOpen={() => setTask(t)} />)}</ul>}
              </>
            )}
          </div>
        </Section>

        <div className="stack">
          <Section title="Ορόσημα" action={<Button size="sm" variant="plain" icon="plus" onClick={() => setMilestone('new')}>Ορόσημο</Button>}>
            {milestones.length === 0 ? <p className="muted pad">Κανένα ορόσημο.</p> : (
              <ul className="list">
                {milestones.map((m) => (
                  <li key={m.id} className={`row ${m.done ? 'is-done' : ''}`}>
                    <button className="check" aria-label={m.done ? `Επαναφορά: ${m.title}` : `Επιτεύχθηκε: ${m.title}`} aria-pressed={m.done} onClick={() => toggleMilestone(m)}><Icon name={m.done ? 'checkCircle' : 'circle'} /></button>
                    <button className="row-main" onClick={() => setMilestone(m)}>
                      <span className="row-text">
                        <span className="row-title">{m.title}</span>
                        <span className={`row-sub ${!m.done && m.dueDate && m.dueDate < today ? 'tone-neg' : ''}`}>{m.done ? `Επιτεύχθηκε ${m.doneAt ? formatDate(m.doneAt.slice(0, 10), { short: true }) : ''}` : m.dueDate ? relativeDay(m.dueDate, today) : 'Χωρίς ημερομηνία'}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Δαπάνες" action={<Button size="sm" variant="plain" icon="plus" onClick={() => setExpense(true)}>Έξοδο</Button>} footnote={spend.unconverted ? `${spend.unconverted} κινήσεις εξαιρέθηκαν (λείπει ισοτιμία).` : 'Μετρούν οι κινήσεις των Οικονομικών που έχουν συνδεθεί με το έργο.'}>
            <div className="kv-list">
              <KV k="Προϋπολογισμός" v={formatMoney(p.budget, p.currency)} />
              <KV k="Δαπάνες" v={formatMoney(spend.spent, p.currency)} strong />
              <KV k="Υπόλοιπο" v={formatMoney(spend.remaining, p.currency)} tone={spend.remaining !== null && spend.remaining < 0 ? 'neg' : null} />
              {spend.income > 0 && <KV k="Έσοδα έργου" v={formatMoney(spend.income, p.currency)} />}
            </div>
            {linkedTx.length > 0 && (
              <ul className="list compact">
                {linkedTx.slice(0, 8).map((t) => (
                  <li key={t.id} className="row"><div className="row-main static"><span className="row-text"><span className="row-title">{t.description || t.category || '—'}</span><span className="row-sub">{formatDate(t.date)}</span></span><span className={`amount ${t.kind === 'income' ? 'tone-pos' : ''}`}>{t.kind === 'income' ? '+' : '−'}{formatMoney(t.amount, t.currency)}</span></div></li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>

      <div className="grid-2">
        <Section title="Αποφάσεις" action={<Button size="sm" variant="plain" icon="plus" onClick={() => setDecision('new')}>Απόφαση</Button>}>
          {decisions.length === 0 ? <p className="muted pad">Καμία απόφαση συνδεδεμένη με το έργο.</p> : <DecisionList items={decisions} onOpen={setDecision} onDecide={setDeciding} onReview={setReviewing} />}
        </Section>
        <Section title="Περιγραφή">
          <p className="pre pad">{p.description || <span className="muted">Δεν έχει συμπληρωθεί.</span>}</p>
          {opp && <p className="footnote">Προέρχεται από την ευκαιρία <a href={`#/opportunities/${opp.id}`}>{opp.title}</a>.</p>}
          {p.startDate && <p className="footnote">Έναρξη {formatDate(p.startDate)}</p>}
        </Section>
      </div>

      {editing && <ProjectForm editing={p} onClose={() => setEditing(false)} />}
      {task && <TaskForm editing={task} onClose={() => setTask(null)} />}
      {milestone && <MilestoneForm projectId={id} editing={milestone === 'new' ? null : milestone} onClose={() => setMilestone(null)} />}
      {expense && <TransactionForm editing={null} preset={{ kind: 'expense', projectId: id, currency: p.currency, description: p.title }} onClose={() => setExpense(false)} />}
      {decision && <DecisionForm editing={decision === 'new' ? null : decision} preset={{ projectId: id }} onClose={() => setDecision(null)} />}
      {deciding && <DecideSheet item={deciding} onClose={() => setDeciding(null)} />}
      {reviewing && <DecisionReviewSheet item={reviewing} onClose={() => setReviewing(null)} />}
    </div>
  );
}

/* ---------------- Objective ---------------- */

export function ObjectiveDetail({ id }: { id: string }) {
  const o = useCollection('objectives').find((x) => x.id === id);
  const views = useProjectViews();
  const [editing, setEditing] = useState(false);
  const [creatingProject, setCreatingProject] = useState(false);
  if (!o) return <NotFound back={{ href: '#/execution/objectives', label: 'Στόχοι' }} />;
  const pr = objectiveView(o, views);
  const projects = views.filter((v) => v.p.objectiveId === id);
  return (
    <div className="page">
      <PageHeader
        back={{ href: '#/execution/objectives', label: 'Στόχοι' }}
        title={o.title}
        subtitle={<><Badge tone={o.status === 'achieved' ? 'pos' : o.status === 'active' ? 'accent' : 'neutral'}>{OBJECTIVE_STATUS[o.status]}</Badge>{o.targetDate && <span>έως {formatDate(o.targetDate)}</span>}{o.tags.map((t) => <Badge key={t}>{t}</Badge>)}</>}
        actions={<Button icon="edit" onClick={() => setEditing(true)}>Επεξεργασία</Button>}
      />
      <Section title="Πρόοδος" footnote={pr.basis === 'key-results' ? 'Μέσος όρος των μετρήσιμων αποτελεσμάτων.' : pr.basis === 'projects' ? 'Μέσος όρος της προόδου των συνδεδεμένων έργων (δεν υπάρχουν μετρήσεις).' : 'Προσθέστε μετρήσιμα αποτελέσματα ή έργα για να υπολογίζεται πρόοδος.'}>
        <div className="card pad"><ProgressBar value={pr.progress} label="Πρόοδος στόχου" /></div>
      </Section>
      {o.keyResults.length > 0 && (
        <Section title="Μετρήσιμα αποτελέσματα" footnote="Πρόοδος = (τρέχουσα − αφετηρία) ÷ (στόχος − αφετηρία). Ενημερώστε την τρέχουσα τιμή όποτε αλλάζει.">
          <ul className="list">{o.keyResults.map((_, i) => <KrRow key={i} o={o} index={i} />)}</ul>
        </Section>
      )}
      <Section title="Έργα" action={<Button size="sm" variant="plain" icon="plus" onClick={() => setCreatingProject(true)}>Έργο</Button>}>
        {projects.length === 0 ? <p className="muted pad">Κανένα έργο δεν υπηρετεί ακόμη αυτόν τον στόχο.</p> : (
          <ul className="list">
            {projects.map((v) => (
              <li key={v.p.id} className="row">
                <a className="row-main" href={`#/execution/projects/${v.p.id}`}>
                  <span className="row-text"><span className="row-title">{v.p.title}</span><ProgressBar value={v.prog.progress} expected={v.health.expected} label={`Πρόοδος ${v.p.title}`} /></span>
                  <HealthBadge health={v.health.health} />
                </a>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {o.description && <Section title="Περιγραφή"><p className="pre pad">{o.description}</p></Section>}
      {editing && <ObjectiveForm editing={o} onClose={() => setEditing(false)} />}
      {creatingProject && <ProjectForm editing={null} preset={{ objectiveId: id }} onClose={() => setCreatingProject(false)} />}
    </div>
  );
}

function KrRow({ o, index }: { o: Objective; index: number }) {
  const k = o.keyResults[index];
  const [val, setVal] = useState(numStr(k.current));
  const changed = parseNumber(val) !== k.current;
  const save = async () => {
    const n = parseNumber(val);
    if (n === null) return toast('Μη έγκυρος αριθμός', 'error');
    try {
      await store.update('objectives', o.id, { keyResults: o.keyResults.map((x, i) => (i === index ? { ...x, current: n } : x)) });
      toast('Ενημερώθηκε');
    } catch (e) {
      toastError(e);
    }
  };
  const fmt = (n: number) => `${formatNumber(n, 2)}${k.unit ? ` ${k.unit}` : ''}`;
  return (
    <li className="row kr-row">
      <div className="row-main static">
        <span className="row-text">
          <span className="row-title">{k.label}</span>
          <span className="row-sub">{fmt(k.start)} → {fmt(k.target)}</span>
          <ProgressBar value={krProgress(k)} label={`Πρόοδος ${k.label}`} />
        </span>
        <form className="kr-update" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <input className="input num" inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} aria-label={`Τρέχουσα τιμή: ${k.label}`} />
          {changed && <button type="submit" className="btn btn-primary btn-sm">OK</button>}
        </form>
      </div>
    </li>
  );
}
