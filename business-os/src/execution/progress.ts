/**
 * Business Execution — progress and review calculations. Pure functions; formulas are documented
 * in docs/EXECUTION.md and tested in execution.test.ts.
 */
import { sumMoney, toBase } from '../core/money';
import { addDays, daysBetween, todayIso } from '../core/util';
import type { CollectionMap, CollectionName, KeyResult, Milestone, Objective, Project, Task, Transaction } from '../core/types';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Local calendar date of an ISO timestamp (a task finished at 00:30 in Athens counts for that day). */
export function localDate(ts: string): string {
  return todayIso(new Date(ts));
}

/* ---------------- Project progress ---------------- */

export interface ProjectProgress {
  progress: number | null; // 0..1
  basis: 'tasks' | 'milestones' | 'status' | null;
  done: number;
  total: number;
}

/**
 * progress = done tasks ÷ all tasks                       if the project has tasks
 *          = reached milestones ÷ all milestones           else, if it has milestones
 *          = 1 if status is done, otherwise unknown (null)  else
 * A project marked done is always 100 %.
 */
export function projectProgress(project: Pick<Project, 'status'>, tasks: Pick<Task, 'status'>[], milestones: Pick<Milestone, 'done'>[]): ProjectProgress {
  if (tasks.length) {
    const done = tasks.filter((t) => t.status === 'done').length;
    return { progress: project.status === 'done' ? 1 : done / tasks.length, basis: 'tasks', done, total: tasks.length };
  }
  if (milestones.length) {
    const done = milestones.filter((m) => m.done).length;
    return { progress: project.status === 'done' ? 1 : done / milestones.length, basis: 'milestones', done, total: milestones.length };
  }
  return { progress: project.status === 'done' ? 1 : null, basis: project.status === 'done' ? 'status' : null, done: 0, total: 0 };
}

export type Health = 'done' | 'closed' | 'overdue' | 'at-risk' | 'on-track' | 'no-dates' | 'unmeasured';

export interface ScheduleHealth {
  health: Health;
  expected: number | null; // share of the schedule elapsed, 0..1
  daysLeft: number | null;
}

/** How far behind the time-based expectation a project may fall before it is "at risk". */
export const AT_RISK_GAP = 0.2;

/**
 * expected = (today − start) ÷ (due − start), clamped to 0..1   (linear plan)
 * done / cancelled                      → done / closed
 * today > due                           → overdue
 * progress < expected − 0.20            → at-risk
 * otherwise                             → on-track
 * Without both dates → no-dates; with dates but no measurable progress → unmeasured
 * (only "overdue" can be judged in those cases).
 */
export function scheduleHealth(project: Pick<Project, 'status' | 'startDate' | 'dueDate'>, progress: number | null, today: string): ScheduleHealth {
  if (project.status === 'done') return { health: 'done', expected: null, daysLeft: null };
  if (project.status === 'cancelled') return { health: 'closed', expected: null, daysLeft: null };
  const daysLeft = project.dueDate ? daysBetween(today, project.dueDate) : null;
  if (project.dueDate && daysLeft! < 0) return { health: 'overdue', expected: 1, daysLeft };
  if (!project.startDate || !project.dueDate) return { health: 'no-dates', expected: null, daysLeft };
  const span = daysBetween(project.startDate, project.dueDate);
  const expected = span <= 0 ? 1 : clamp01(daysBetween(project.startDate, today) / span);
  if (progress !== null && progress < expected - AT_RISK_GAP) return { health: 'at-risk', expected, daysLeft };
  return { health: progress === null ? 'unmeasured' : 'on-track', expected, daysLeft };
}

/* ---------------- Objectives & key results ---------------- */

/**
 * KR progress = (current − start) ÷ (target − start), clamped to 0..1.
 * Works for decreasing targets too (e.g. cost from 1000 → 600: current 800 → 50 %).
 * If target = start the KR is complete when current has reached it.
 */
export function krProgress(kr: Pick<KeyResult, 'start' | 'target' | 'current'>): number {
  const span = kr.target - kr.start;
  if (span === 0) return kr.target >= kr.start ? (kr.current >= kr.target ? 1 : 0) : 0;
  return clamp01((kr.current - kr.start) / span);
}

export interface ObjectiveProgress {
  progress: number | null;
  basis: 'key-results' | 'projects' | 'status' | null;
}

/**
 * progress = mean of key-result progress            if the objective has key results
 *          = mean of measurable linked project progress   else, if any
 *          = 1 if achieved, otherwise unknown        else
 */
export function objectiveProgress(o: Pick<Objective, 'keyResults' | 'status'>, projectProgresses: (number | null)[]): ObjectiveProgress {
  if (o.keyResults.length) return { progress: o.keyResults.reduce((s, k) => s + krProgress(k), 0) / o.keyResults.length, basis: 'key-results' };
  const p = projectProgresses.filter((x): x is number => x !== null);
  if (p.length) return { progress: p.reduce((s, x) => s + x, 0) / p.length, basis: 'projects' };
  return { progress: o.status === 'achieved' ? 1 : null, basis: o.status === 'achieved' ? 'status' : null };
}

/* ---------------- Budget ---------------- */

export interface ProjectSpend {
  spent: number; // expenses linked to the project, in the project's currency
  income: number; // income linked to the project
  budget: number | null;
  remaining: number | null;
  usedPct: number | null; // spent ÷ budget
  unconverted: number; // linked transactions that could not be converted
}

/**
 * Linked transactions are converted to the base currency with the user's rates and then into the
 * project's currency (base → project uses 1 ÷ rate). Unconvertible ones are counted, not guessed.
 */
export function projectSpend(project: Pick<Project, 'id' | 'budget' | 'currency'>, txs: Transaction[], fx: { baseCurrency: string; rates: Record<string, number> }): ProjectSpend {
  const toProject = (amount: number, currency: string): number | null => {
    if (currency === project.currency) return amount;
    const base = toBase(amount, currency, fx.baseCurrency, fx.rates);
    if (base === null) return null;
    if (project.currency === fx.baseCurrency) return base;
    const r = fx.rates[project.currency];
    return r && r > 0 ? base / r : null;
  };
  const exp: number[] = [];
  const inc: number[] = [];
  let unconverted = 0;
  for (const t of txs) {
    if (t.projectId !== project.id) continue;
    const v = toProject(t.amount, t.currency);
    if (v === null) {
      unconverted++;
      continue;
    }
    (t.kind === 'expense' ? exp : inc).push(v);
  }
  const spent = sumMoney(exp);
  return {
    spent,
    income: sumMoney(inc),
    budget: project.budget,
    remaining: project.budget === null ? null : sumMoney([project.budget, -spent]),
    usedPct: project.budget ? spent / project.budget : null,
    unconverted,
  };
}

/* ---------------- Task buckets ---------------- */

export interface TaskBuckets {
  overdue: Task[];
  today: Task[];
  doing: Task[]; // in progress, not overdue/today
  week: Task[]; // due within the next 7 days
  later: Task[];
  noDate: Task[];
  done: Task[];
}

const PRIO: Record<string, number> = { high: 0, normal: 1, low: 2 };
const byDueThenPrio = (a: Task, b: Task) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || PRIO[a.priority] - PRIO[b.priority] || a.createdAt.localeCompare(b.createdAt);

export function taskBuckets(tasks: Task[], today: string): TaskBuckets {
  const b: TaskBuckets = { overdue: [], today: [], doing: [], week: [], later: [], noDate: [], done: [] };
  const weekEnd = addDays(today, 7);
  for (const t of tasks) {
    if (t.status === 'done') b.done.push(t);
    else if (t.dueDate && t.dueDate < today) b.overdue.push(t);
    else if (t.dueDate === today) b.today.push(t);
    else if (t.status === 'doing') b.doing.push(t);
    else if (t.dueDate && t.dueDate <= weekEnd) b.week.push(t);
    else if (t.dueDate) b.later.push(t);
    else b.noDate.push(t);
  }
  for (const k of Object.keys(b) as (keyof TaskBuckets)[]) b[k].sort(byDueThenPrio);
  b.done.sort((a, c) => (c.doneAt ?? '').localeCompare(a.doneAt ?? ''));
  return b;
}

/* ---------------- Weekly review ---------------- */

/** Monday (local) of the week containing `iso`. */
export function weekStart(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dow = (new Date(y, m - 1, d).getDay() + 6) % 7; // Monday = 0
  return addDays(iso, -dow);
}

export const weekEnd = (start: string) => addDays(start, 6);

export const FACT_LABELS: Record<string, string> = {
  tasksDone: 'Εργασίες που ολοκληρώθηκαν',
  tasksOpenOverdue: 'Εκπρόθεσμες εργασίες (στο τέλος της εβδομάδας)',
  milestonesDone: 'Ορόσημα που επιτεύχθηκαν',
  decisionsMade: 'Αποφάσεις που πάρθηκαν',
  income: 'Έσοδα',
  expense: 'Έξοδα',
  net: 'Καθαρό αποτέλεσμα',
  unconverted: 'Κινήσεις χωρίς ισοτιμία (εκτός συνόλων)',
  interactions: 'Επικοινωνίες με επαφές',
  followupsDone: 'Υπενθυμίσεις που ολοκληρώθηκαν',
  newOpportunities: 'Νέες ευκαιρίες',
  newInsights: 'Νέες τάσεις & ευρήματα',
};
export const MONEY_FACTS = new Set(['income', 'expense', 'net']);

type Data = { [K in CollectionName]: CollectionMap[K][] };

/**
 * Facts for the week [start, start + 6], counted by LOCAL date:
 * timestamps (doneAt, decidedAt, createdAt) are converted to the device's calendar date first.
 * "Overdue" is evaluated as of the last day of the week (or today, if earlier).
 */
export function weekFacts(data: Data, start: string, fx: { baseCurrency: string; rates: Record<string, number> }, today = todayIso()): Record<string, number> {
  const end = weekEnd(start);
  const inWeek = (d: string | null | undefined) => !!d && d >= start && d <= end;
  const inWeekTs = (ts: string | null | undefined) => !!ts && inWeek(localDate(ts));
  const asOf = today < end ? today : end;
  const inc: number[] = [];
  const exp: number[] = [];
  let unconverted = 0;
  for (const t of data.transactions) {
    if (!inWeek(t.date)) continue;
    const v = toBase(t.amount, t.currency, fx.baseCurrency, fx.rates);
    if (v === null) unconverted++;
    else (t.kind === 'income' ? inc : exp).push(v);
  }
  const income = sumMoney(inc);
  const expense = sumMoney(exp);
  return {
    tasksDone: data.tasks.filter((t) => t.status === 'done' && inWeekTs(t.doneAt)).length,
    tasksOpenOverdue: data.tasks.filter((t) => t.status !== 'done' && !!t.dueDate && t.dueDate < asOf).length,
    milestonesDone: data.milestones.filter((m) => m.done && inWeekTs(m.doneAt)).length,
    decisionsMade: data.decisions.filter((d) => d.status === 'decided' && inWeekTs(d.decidedAt)).length,
    income,
    expense,
    net: sumMoney([income, -expense]),
    unconverted,
    interactions: data.interactions.filter((i) => inWeek(i.date)).length,
    followupsDone: data.followups.filter((f) => f.done && inWeekTs(f.doneAt)).length,
    newOpportunities: data.opportunities.filter((o) => inWeekTs(o.createdAt)).length,
    newInsights: data.insights.filter((i) => inWeekTs(i.createdAt)).length,
  };
}

/** Non-empty lines of a text block, trimmed of bullets ("- ", "• ", "1. "). */
export function focusLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
    .slice(0, 20);
}
