import { useMemo, useState } from 'react';
import { navigate, useCollection, useSettings } from '../../app/hooks';
import { exportCsv } from '../../app/actions';
import { formatMoney, formatPercent } from '../../core/money';
import { addDays, formatDate, matches, relativeDay, todayIso } from '../../core/util';
import type { Decision, Milestone, Objective, Project, Task, WeeklyReview } from '../../core/types';
import { focusLines, objectiveProgress, projectProgress, scheduleHealth, taskBuckets, weekStart, type ProjectProgress, type ScheduleHealth } from '../../execution/progress';
import { Badge, Button, Empty, PageHeader, SearchField, Section, Segmented, Stat } from '../../ui/primitives';
import { Icon } from '../../ui/icons';
import { OBJECTIVE_STATUS, PROJECT_STATUS } from '../../ui/labels';
import { DecideSheet, DecisionForm, DecisionReviewSheet, ObjectiveForm, ProjectForm, ReviewSheet, TaskForm } from './forms';
import { HealthBadge, ProgressBar, QuickAddTask, TaskRow } from './shared';

const TABS = [
  ['', 'Επισκόπηση'],
  ['tasks', 'Εργασίες'],
  ['projects', 'Έργα'],
  ['objectives', 'Στόχοι'],
  ['decisions', 'Αποφάσεις'],
  ['reviews', 'Ανασκοπήσεις'],
] as const;

export function ExecutionPage({ tab }: { tab?: string }) {
  const active = TABS.some(([k]) => k === tab) ? tab! : '';
  return (
    <div className="page">
      <PageHeader title="Εκτέλεση" subtitle="Στόχοι, έργα, εργασίες, αποφάσεις και εβδομαδιαία ανασκόπηση" />
      <div className="tabs" role="tablist" aria-label="Ενότητες εκτέλεσης">
        {TABS.map(([k, l]) => (
          <a key={k} role="tab" aria-selected={active === k} className={active === k ? 'on' : ''} href={`#/execution${k ? '/' + k : ''}`}>{l}</a>
        ))}
      </div>
      {active === '' && <Overview />}
      {active === 'tasks' && <Tasks />}
      {active === 'projects' && <Projects />}
      {active === 'objectives' && <Objectives />}
      {active === 'decisions' && <Decisions />}
      {active === 'reviews' && <Reviews />}
    </div>
  );
}

/* ---------------- shared computations ---------------- */

export interface ProjectView {
  p: Project;
  prog: ProjectProgress;
  health: ScheduleHealth;
}

export function useProjectViews(): ProjectView[] {
  const projects = useCollection('projects');
  const tasks = useCollection('tasks');
  const milestones = useCollection('milestones');
  const today = todayIso();
  return useMemo(() => {
    const t = new Map<string, Task[]>();
    const m = new Map<string, Milestone[]>();
    for (const x of tasks) if (x.projectId) t.set(x.projectId, [...(t.get(x.projectId) ?? []), x]);
    for (const x of milestones) m.set(x.projectId, [...(m.get(x.projectId) ?? []), x]);
    return projects.map((p) => {
      const prog = projectProgress(p, t.get(p.id) ?? [], m.get(p.id) ?? []);
      return { p, prog, health: scheduleHealth(p, prog.progress, today) };
    });
  }, [projects, tasks, milestones, today]);
}

export function objectiveView(o: Objective, views: ProjectView[]) {
  return objectiveProgress(o, views.filter((v) => v.p.objectiveId === o.id && v.p.status !== 'cancelled').map((v) => v.prog.progress));
}

const OPEN_PROJECT = new Set(['planned', 'active', 'onhold']);

function ProjectRow({ v }: { v: ProjectView }) {
  return (
    <li className="row">
      <a className="row-main" href={`#/execution/projects/${v.p.id}`}>
        <span className="row-text">
          <span className="row-title">{v.p.title}</span>
          <span className="row-sub">{PROJECT_STATUS[v.p.status]}{v.p.dueDate ? ` · ${relativeDay(v.p.dueDate)}` : ''}{v.prog.total ? ` · ${v.prog.done}/${v.prog.total} ${v.prog.basis === 'tasks' ? 'εργασίες' : 'ορόσημα'}` : ''}</span>
          <ProgressBar value={v.prog.progress} expected={v.health.expected} label={`Πρόοδος ${v.p.title}`} />
        </span>
        <HealthBadge health={v.health.health} />
        <Icon name="chevronRight" size={16} className="chev" />
      </a>
    </li>
  );
}

function ObjectiveRow({ o, views }: { o: Objective; views: ProjectView[] }) {
  const pr = objectiveView(o, views);
  return (
    <li className="row">
      <a className="row-main" href={`#/execution/objectives/${o.id}`}>
        <span className="row-text">
          <span className="row-title">{o.title}</span>
          <span className="row-sub">{OBJECTIVE_STATUS[o.status]}{o.targetDate ? ` · έως ${formatDate(o.targetDate, { short: true })}` : ''}{o.keyResults.length ? ` · ${o.keyResults.length} μετρήσεις` : ''}</span>
          <ProgressBar value={pr.progress} label={`Πρόοδος ${o.title}`} />
        </span>
        <Icon name="chevronRight" size={16} className="chev" />
      </a>
    </li>
  );
}

/* ---------------- Overview ---------------- */

function Overview() {
  const tasks = useCollection('tasks');
  const objectives = useCollection('objectives');
  const decisions = useCollection('decisions');
  const reviews = useCollection('reviews');
  const views = useProjectViews();
  const today = todayIso();
  const b = useMemo(() => taskBuckets(tasks, today), [tasks, today]);
  const [taskEdit, setTaskEdit] = useState<Task | null>(null);
  const [review, setReview] = useState<WeeklyReview | 'new' | null>(null);
  const [decReview, setDecReview] = useState<Decision | null>(null);
  const activeProjects = views.filter((v) => OPEN_PROJECT.has(v.p.status));
  const risky = activeProjects.filter((v) => v.health.health === 'at-risk' || v.health.health === 'overdue');
  const activeObjectives = objectives.filter((o) => o.status === 'active');
  const thisWeek = weekStart(today);
  const currentReview = reviews.find((r) => r.weekStart === thisWeek);
  const dueReviews = decisions.filter((d) => d.status === 'decided' && d.reviewAt && d.reviewAt <= today);
  const focus = [...b.overdue, ...b.today, ...b.doing];

  if (tasks.length + views.length + objectives.length === 0)
    return (
      <Section className="onboard">
        <h2 className="onboard-title">Από τη στρατηγική στην καθημερινή δουλειά</h2>
        <ol className="steps">
          <li><a href="#/execution/objectives">Ορίστε έναν στόχο</a> με μετρήσιμα αποτελέσματα (π.χ. μηνιαίο κέρδος από 0 σε 3.000 €).</li>
          <li><a href="#/execution/projects">Δημιουργήστε έργα</a> που υπηρετούν τον στόχο, με προθεσμίες και προϋπολογισμό.</li>
          <li><a href="#/execution/tasks">Σπάστε τα έργα σε εργασίες</a> — η πρόοδος υπολογίζεται από τις ολοκληρωμένες.</li>
          <li>Κάθε εβδομάδα, κάντε <a href="#/execution/reviews">ανασκόπηση</a>: τα γεγονότα συγκεντρώνονται αυτόματα.</li>
        </ol>
        <QuickAddTask placeholder="Ή γράψτε μια εργασία και πατήστε Enter…" />
      </Section>
    );

  return (
    <>
      <div className="kpis kpis-4">
        <Stat label="Για σήμερα" value={b.today.length + b.overdue.length} sub={b.overdue.length ? <span className="tone-neg">{b.overdue.length} εκπρόθεσμες</span> : 'Καμία εκπρόθεσμη'} />
        <Stat label="Επόμενες 7 ημέρες" value={b.week.length} sub={`${b.doing.length} σε εξέλιξη`} />
        <Stat label="Ενεργά έργα" value={activeProjects.length} sub={risky.length ? <span className="tone-warn">{risky.length} σε κίνδυνο / εκπρόθεσμα</span> : 'Όλα εντός πλάνου'} />
        <Stat label="Ενεργοί στόχοι" value={activeObjectives.length} sub={activeObjectives.length ? `Μέση πρόοδος ${formatPercent(avg(activeObjectives.map((o) => objectiveView(o, views).progress)), 0)}` : '—'} />
      </div>

      <div className="grid-2">
        <Section title="Σήμερα" action={<a className="link-sm" href="#/execution/tasks">Όλες οι εργασίες</a>}>
          <div className="card">
            <QuickAddTask dueDate={today} placeholder="Εργασία για σήμερα…" />
            {focus.length === 0 ? <p className="muted pad">Τίποτα εκπρόθεσμο ή για σήμερα.</p> : <ul className="list">{focus.slice(0, 10).map((t) => <TaskRow key={t.id} t={t} onOpen={() => setTaskEdit(t)} />)}</ul>}
          </div>
        </Section>

        <div className="stack">
          <Section title="Εβδομαδιαία ανασκόπηση">
            <div className="card review-card">
              <div>
                <p className="row-title">Εβδομάδα {formatDate(thisWeek, { short: true })}</p>
                <p className="muted small">{currentReview ? `Ολοκληρώθηκε · ${'★'.repeat(currentReview.rating)}` : 'Δεν έχει γίνει ακόμη.'}</p>
              </div>
              <Button variant={currentReview ? 'secondary' : 'primary'} onClick={() => setReview(currentReview ?? 'new')}>{currentReview ? 'Προβολή' : 'Έναρξη'}</Button>
            </div>
          </Section>
          {dueReviews.length > 0 && (
            <Section title="Αποφάσεις για επανεξέταση">
              <ul className="list">
                {dueReviews.map((d) => (
                  <li key={d.id} className="row">
                    <button className="row-main" onClick={() => setDecReview(d)}><span className="row-text"><span className="row-title">{d.title}</span><span className="row-sub">Επανεξέταση {relativeDay(d.reviewAt!, today)}</span></span></button>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      </div>

      <div className="grid-2">
        <Section title="Έργα σε εξέλιξη" action={<a className="link-sm" href="#/execution/projects">Όλα</a>}>
          {activeProjects.length === 0 ? <Empty title="Κανένα ενεργό έργο" /> : <ul className="list">{[...activeProjects].sort(byHealth).slice(0, 6).map((v) => <ProjectRow key={v.p.id} v={v} />)}</ul>}
        </Section>
        <Section title="Στόχοι" action={<a className="link-sm" href="#/execution/objectives">Όλοι</a>}>
          {activeObjectives.length === 0 ? <Empty title="Κανένας ενεργός στόχος" /> : <ul className="list">{activeObjectives.map((o) => <ObjectiveRow key={o.id} o={o} views={views} />)}</ul>}
        </Section>
      </div>

      {taskEdit && <TaskForm editing={taskEdit} onClose={() => setTaskEdit(null)} />}
      {review && <ReviewSheet weekStartIso={review === 'new' ? thisWeek : review.weekStart} editing={review === 'new' ? null : review} onClose={() => setReview(null)} />}
      {decReview && <DecisionReviewSheet item={decReview} onClose={() => setDecReview(null)} />}
    </>
  );
}

const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
};
const HEALTH_ORDER = ['overdue', 'at-risk', 'on-track', 'unmeasured', 'no-dates', 'done', 'closed'];
const byHealth = (a: ProjectView, b: ProjectView) => HEALTH_ORDER.indexOf(a.health.health) - HEALTH_ORDER.indexOf(b.health.health) || (a.p.dueDate ?? '9999').localeCompare(b.p.dueDate ?? '9999');

/* ---------------- Tasks ---------------- */

function Tasks() {
  const tasks = useCollection('tasks');
  const projects = useCollection('projects');
  const [show, setShow] = useState<'open' | 'done'>('open');
  const [project, setProject] = useState('all');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Task | 'new' | null>(null);
  const today = todayIso();
  const filtered = tasks.filter((t) => (project === 'all' ? true : project === 'none' ? !t.projectId : t.projectId === project)).filter((t) => matches(q, t.title, t.notes));
  const b = taskBuckets(filtered, today);
  const groups: [string, Task[]][] = [
    ['Εκπρόθεσμες', b.overdue], ['Σήμερα', b.today], ['Σε εξέλιξη', b.doing], ['Επόμενες 7 ημέρες', b.week], ['Αργότερα', b.later], ['Χωρίς προθεσμία', b.noDate],
  ];
  return (
    <>
      <div className="toolbar">
        <Segmented label="Εμφάνιση" size="sm" value={show} onChange={setShow} options={[{ value: 'open', label: 'Ανοιχτές' }, { value: 'done', label: `Ολοκληρωμένες (${tasks.filter((t) => t.status === 'done').length})` }]} />
        {projects.length > 0 && (
          <div className="select-wrap sm">
            <select className="input select" aria-label="Έργο" value={project} onChange={(e) => setProject(e.target.value)}>
              <option value="all">Όλα τα έργα</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              <option value="none">Χωρίς έργο</option>
            </select>
          </div>
        )}
        {tasks.length > 8 && <SearchField value={q} onChange={setQ} />}
        <span className="spacer" />
        {tasks.length > 0 && <Button icon="download" aria-label="Εξαγωγή CSV" onClick={() => exportCsv('tasks')} />}
        <Button variant="primary" icon="plus" onClick={() => setEditing('new')}>Εργασία</Button>
      </div>
      {show === 'open' ? (
        <>
          <div className="card quick-card"><QuickAddTask projectId={project !== 'all' && project !== 'none' ? project : null} /></div>
          {groups.every(([, l]) => l.length === 0) && <Section><Empty title={tasks.length ? 'Δεν υπάρχουν ανοιχτές εργασίες' : 'Καμία εργασία'} text="Γράψτε μια εργασία παραπάνω και πατήστε Enter." /></Section>}
          {groups.filter(([, l]) => l.length).map(([title, l]) => (
            <Section key={title} title={<>{title} <span className="muted small">{l.length}</span></>}>
              <ul className="list">{l.map((t) => <TaskRow key={t.id} t={t} onOpen={() => setEditing(t)} />)}</ul>
            </Section>
          ))}
        </>
      ) : (
        <Section footnote={b.done.length > 100 ? 'Εμφανίζονται οι 100 πιο πρόσφατες.' : undefined}>
          {b.done.length === 0 ? <Empty title="Καμία ολοκληρωμένη εργασία" /> : <ul className="list">{b.done.slice(0, 100).map((t) => <TaskRow key={t.id} t={t} onOpen={() => setEditing(t)} />)}</ul>}
        </Section>
      )}
      {editing && <TaskForm editing={editing === 'new' ? null : editing} preset={{ projectId: project !== 'all' && project !== 'none' ? project : null }} onClose={() => setEditing(null)} />}
    </>
  );
}

/* ---------------- Projects ---------------- */

function Projects() {
  const views = useProjectViews();
  const [filter, setFilter] = useState<'open' | 'closed' | 'all'>('open');
  const [creating, setCreating] = useState(false);
  const rows = views.filter((v) => (filter === 'all' ? true : filter === 'open' ? OPEN_PROJECT.has(v.p.status) : !OPEN_PROJECT.has(v.p.status))).sort(byHealth);
  return (
    <>
      <div className="toolbar">
        {views.length > 0 && <Segmented label="Φίλτρο" size="sm" value={filter} onChange={setFilter} options={[{ value: 'open', label: 'Ενεργά' }, { value: 'closed', label: 'Κλειστά' }, { value: 'all', label: 'Όλα' }]} />}
        <span className="spacer" />
        {views.length > 0 && <Button icon="download" aria-label="Εξαγωγή CSV" onClick={() => exportCsv('projects')} />}
        <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Έργο</Button>
      </div>
      <Section footnote={views.length ? 'Πρόοδος = ολοκληρωμένες εργασίες ÷ σύνολο (ή ορόσημα, αν δεν υπάρχουν εργασίες). Η κάθετη γραμμή δείχνει την αναμενόμενη πρόοδο βάσει χρόνου.' : undefined}>
        {views.length === 0 ? (
          <Empty title="Κανένα έργο" text="Ένα έργο έχει αρχή, προθεσμία, εργασίες, ορόσημα και, προαιρετικά, προϋπολογισμό." action={<Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Νέο έργο</Button>} />
        ) : rows.length === 0 ? <Empty title="Κανένα έργο σε αυτή την κατηγορία" /> : <ul className="list">{rows.map((v) => <ProjectRow key={v.p.id} v={v} />)}</ul>}
      </Section>
      {creating && <ProjectForm editing={null} onClose={() => setCreating(false)} onSaved={(p) => navigate(`/execution/projects/${p.id}`)} />}
    </>
  );
}

/* ---------------- Objectives ---------------- */

function Objectives() {
  const objectives = useCollection('objectives');
  const views = useProjectViews();
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState<'active' | 'all'>('active');
  const rows = objectives.filter((o) => filter === 'all' || o.status === 'active').sort((a, b) => (a.targetDate ?? '9999').localeCompare(b.targetDate ?? '9999'));
  return (
    <>
      <div className="toolbar">
        {objectives.length > 0 && <Segmented label="Φίλτρο" size="sm" value={filter} onChange={setFilter} options={[{ value: 'active', label: 'Ενεργοί' }, { value: 'all', label: 'Όλοι' }]} />}
        <span className="spacer" />
        {objectives.length > 0 && <Button icon="download" aria-label="Εξαγωγή CSV" onClick={() => exportCsv('objectives')} />}
        <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Στόχος</Button>
      </div>
      <Section footnote={objectives.length ? 'Πρόοδος στόχου = μέσος όρος των μετρήσιμων αποτελεσμάτων· αν δεν έχει, μέσος όρος της προόδου των έργων του.' : undefined}>
        {objectives.length === 0 ? (
          <Empty title="Κανένας στόχος" text="Ορίστε τι θέλετε να πετύχετε και πώς θα το μετρήσετε. Τα έργα συνδέονται με στόχους." action={<Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Νέος στόχος</Button>} />
        ) : rows.length === 0 ? <Empty title="Κανένας ενεργός στόχος" /> : <ul className="list">{rows.map((o) => <ObjectiveRow key={o.id} o={o} views={views} />)}</ul>}
      </Section>
      {creating && <ObjectiveForm editing={null} onClose={() => setCreating(false)} onSaved={(o) => navigate(`/execution/objectives/${o.id}`)} />}
    </>
  );
}

/* ---------------- Decision journal ---------------- */

export function DecisionList({ items, onOpen, onDecide, onReview }: { items: Decision[]; onOpen: (d: Decision) => void; onDecide: (d: Decision) => void; onReview: (d: Decision) => void }) {
  const today = todayIso();
  return (
    <ul className="list">
      {items.map((d) => {
        const reviewDue = d.status === 'decided' && !!d.reviewAt && d.reviewAt <= today;
        return (
          <li key={d.id} className="row">
            <button className="row-main" onClick={() => onOpen(d)}>
              <span className="row-text">
                <span className="row-title">{d.title}</span>
                <span className="row-sub">
                  {d.status === 'pending'
                    ? d.dueDate ? <span className={d.dueDate < today ? 'tone-neg' : ''}>Προθεσμία {relativeDay(d.dueDate, today)}</span> : 'Χωρίς προθεσμία'
                    : <>{d.decidedAt ? `Αποφασίστηκε ${formatDate(d.decidedAt.slice(0, 10), { short: true })}` : 'Αποφασίστηκε'}{d.review ? ' · επανεξετάστηκε' : d.reviewAt ? ` · επανεξέταση ${relativeDay(d.reviewAt, today)}` : ''}</>}
                </span>
              </span>
            </button>
            {d.status === 'pending' && <Button size="sm" onClick={() => onDecide(d)}>Απόφαση</Button>}
            {reviewDue && <Button size="sm" onClick={() => onReview(d)}>Επανεξέταση</Button>}
          </li>
        );
      })}
    </ul>
  );
}

function Decisions() {
  const decisions = useCollection('decisions');
  const [filter, setFilter] = useState<'pending' | 'review' | 'decided' | 'all'>('pending');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Decision | 'new' | null>(null);
  const [deciding, setDeciding] = useState<Decision | null>(null);
  const [reviewing, setReviewing] = useState<Decision | null>(null);
  const today = todayIso();
  const due = (d: Decision) => d.status === 'decided' && !!d.reviewAt && d.reviewAt <= today;
  const rows = decisions
    .filter((d) => (filter === 'all' ? true : filter === 'pending' ? d.status === 'pending' : filter === 'review' ? due(d) : d.status === 'decided'))
    .filter((d) => matches(q, d.title, d.context, d.outcome, d.review))
    .sort((a, b) => (a.status === 'pending' ? (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') : (b.decidedAt ?? '').localeCompare(a.decidedAt ?? '')));
  const counts = { pending: decisions.filter((d) => d.status === 'pending').length, review: decisions.filter(due).length, decided: decisions.filter((d) => d.status === 'decided').length };
  return (
    <>
      <div className="toolbar">
        <Segmented label="Φίλτρο" size="sm" value={filter} onChange={setFilter} options={[{ value: 'pending', label: `Εκκρεμείς ${counts.pending}` }, { value: 'review', label: `Επανεξέταση ${counts.review}` }, { value: 'decided', label: `Αποφασισμένες ${counts.decided}` }, { value: 'all', label: 'Όλες' }]} />
        {decisions.length > 6 && <SearchField value={q} onChange={setQ} />}
        <span className="spacer" />
        {decisions.length > 0 && <Button icon="download" aria-label="Εξαγωγή CSV" onClick={() => exportCsv('decisions')} />}
        <Button variant="primary" icon="plus" onClick={() => setEditing('new')}>Απόφαση</Button>
      </div>
      <Section footnote="Ημερολόγιο αποφάσεων: καταγράψτε τι περιμένετε πριν αποφασίσετε και συγκρίνετε με το αποτέλεσμα στην επανεξέταση.">
        {decisions.length === 0 ? (
          <Empty title="Καμία απόφαση" action={<Button variant="primary" icon="plus" onClick={() => setEditing('new')}>Νέα απόφαση</Button>} />
        ) : rows.length === 0 ? <Empty title="Τίποτα σε αυτή την κατηγορία" /> : <DecisionList items={rows} onOpen={setEditing} onDecide={setDeciding} onReview={setReviewing} />}
      </Section>
      {editing && <DecisionForm editing={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {deciding && <DecideSheet item={deciding} onClose={() => setDeciding(null)} />}
      {reviewing && <DecisionReviewSheet item={reviewing} onClose={() => setReviewing(null)} />}
    </>
  );
}

/* ---------------- Weekly reviews ---------------- */

function Reviews() {
  const reviews = useCollection('reviews');
  const settings = useSettings();
  const [open, setOpen] = useState<{ week: string; r: WeeklyReview | null } | null>(null);
  const today = todayIso();
  const thisWeek = weekStart(today);
  const lastWeek = weekStart(addDays(thisWeek, -7));
  const has = (w: string) => reviews.find((r) => r.weekStart === w) ?? null;
  const rows = [...reviews].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  return (
    <>
      <div className="grid-2">
        {[[thisWeek, 'Αυτή η εβδομάδα'], [lastWeek, 'Προηγούμενη εβδομάδα']].map(([w, label]) => (
          <Section key={w} title={label}>
            <div className="card review-card">
              <div>
                <p className="row-title">{formatDate(w, { short: true })} – {formatDate(addDays(w, 6), { short: true })}</p>
                <p className="muted small">{has(w) ? `Ολοκληρώθηκε · ${'★'.repeat(has(w)!.rating)}` : 'Χωρίς ανασκόπηση'}</p>
              </div>
              <Button variant={has(w) ? 'secondary' : 'primary'} onClick={() => setOpen({ week: w, r: has(w) })}>{has(w) ? 'Προβολή' : 'Έναρξη'}</Button>
            </div>
          </Section>
        ))}
      </div>
      <Section title="Ιστορικό" action={reviews.length ? <Button size="sm" variant="plain" icon="download" aria-label="Εξαγωγή CSV" onClick={() => exportCsv('reviews')} /> : undefined}>
        {rows.length === 0 ? <Empty title="Καμία ανασκόπηση ακόμη" text="15 λεπτά κάθε εβδομάδα: τι έγινε, τι μάθατε, πού εστιάζετε. Τα στοιχεία της εβδομάδας συμπληρώνονται αυτόματα." /> : (
          <ul className="list">
            {rows.map((r) => (
              <li key={r.id} className="row">
                <button className="row-main" onClick={() => setOpen({ week: r.weekStart, r })}>
                  <span className="row-text">
                    <span className="row-title">Εβδομάδα {formatDate(r.weekStart)}</span>
                    <span className="row-sub">{r.facts.tasksDone ?? 0} εργασίες · καθαρό {formatMoney(r.facts.net ?? 0, settings.baseCurrency)}{focusLines(r.nextFocus)[0] ? ` · ${focusLines(r.nextFocus)[0].slice(0, 60)}` : ''}</span>
                  </span>
                  <Badge tone={r.rating >= 4 ? 'pos' : r.rating <= 2 ? 'warn' : 'neutral'}>{'★'.repeat(r.rating)}</Badge>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {open && <ReviewSheet weekStartIso={open.week} editing={open.r} onClose={() => setOpen(null)} />}
    </>
  );
}

