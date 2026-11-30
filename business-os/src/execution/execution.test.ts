import { describe, expect, it } from 'vitest';
import { focusLines, krProgress, localDate, objectiveProgress, projectProgress, projectSpend, scheduleHealth, taskBuckets, weekFacts, weekStart } from './progress';
import { COLLECTIONS, sanitizeMobileTabs, type Task, type Transaction } from '../core/types';
import { planDelete } from '../core/references';
import { memoryBackend } from '../core/db';
import { Store } from '../core/store';
import { validate } from '../core/schema';
import { parseBackup } from '../core/backup';

const T = '2026-01-01T00:00:00.000Z';
const task = (id: string, extra: Partial<Task> = {}): Task => ({ id, createdAt: T, updatedAt: T, title: id, projectId: null, status: 'todo', priority: 'normal', dueDate: null, notes: '', doneAt: null, ...extra });
const tx = (kind: 'income' | 'expense', amount: number, currency = 'EUR', projectId: string | null = 'p'): Transaction => ({
  id: kind + amount + currency, createdAt: T, updatedAt: T, date: '2026-11-25', kind, amount, currency, category: '', description: '', contactId: null, dealId: null, projectId,
});
const emptyData = () => Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as never as Parameters<typeof planDelete>[0];

describe('project progress', () => {
  it('uses tasks first, then milestones, then status', () => {
    expect(projectProgress({ status: 'active' }, [{ status: 'done' }, { status: 'todo' }, { status: 'doing' }, { status: 'done' }], [{ done: false }])).toEqual({ progress: 0.5, basis: 'tasks', done: 2, total: 4 });
    expect(projectProgress({ status: 'active' }, [], [{ done: true }, { done: false }, { done: false }, { done: false }]).progress).toBe(0.25);
    expect(projectProgress({ status: 'active' }, [], []).progress).toBeNull();
    expect(projectProgress({ status: 'done' }, [{ status: 'todo' }], []).progress).toBe(1);
    expect(projectProgress({ status: 'done' }, [], [])).toEqual({ progress: 1, basis: 'status', done: 0, total: 0 });
  });
});

describe('schedule health', () => {
  const p = { status: 'active' as const, startDate: '2026-11-01', dueDate: '2026-12-31' }; // 60-day span
  it('linear expectation and at-risk threshold of 20 points', () => {
    const h = scheduleHealth(p, 0.3, '2026-12-01'); // 30/60 elapsed = 0.5
    expect(h.expected).toBe(0.5);
    expect(h.health).toBe('on-track'); // 0.3 is exactly 0.5 − 0.2 → not below
    expect(scheduleHealth(p, 0.29, '2026-12-01').health).toBe('at-risk');
    expect(h.daysLeft).toBe(30);
  });
  it('overdue, done, closed, missing dates, unmeasured', () => {
    expect(scheduleHealth(p, 0.9, '2027-01-01').health).toBe('overdue');
    expect(scheduleHealth({ ...p, status: 'done' }, 0.1, '2027-01-01').health).toBe('done');
    expect(scheduleHealth({ ...p, status: 'cancelled' }, 0, '2027-01-01').health).toBe('closed');
    expect(scheduleHealth({ ...p, startDate: null }, 0, '2026-12-01').health).toBe('no-dates');
    expect(scheduleHealth({ ...p, startDate: null, dueDate: '2026-11-01' }, null, '2026-12-01').health).toBe('overdue');
    expect(scheduleHealth(p, null, '2026-12-01').health).toBe('unmeasured');
  });
  it('before the start date nothing is expected yet', () => {
    expect(scheduleHealth(p, 0, '2026-10-01').expected).toBe(0);
  });
});

describe('key results & objectives', () => {
  it('increasing, decreasing, clamped and zero-span targets', () => {
    expect(krProgress({ start: 0, target: 50, current: 20 })).toBe(0.4);
    expect(krProgress({ start: 1000, target: 600, current: 800 })).toBe(0.5); // cost reduction
    expect(krProgress({ start: 0, target: 10, current: 15 })).toBe(1);
    expect(krProgress({ start: 0, target: 10, current: -5 })).toBe(0);
    expect(krProgress({ start: 5, target: 5, current: 5 })).toBe(1);
    expect(krProgress({ start: 5, target: 5, current: 4 })).toBe(0);
  });
  it('objective = mean of KRs, else mean of projects, else status', () => {
    const krs = [{ label: 'a', unit: '', start: 0, target: 10, current: 5 }, { label: 'b', unit: '', start: 0, target: 4, current: 4 }];
    expect(objectiveProgress({ keyResults: krs, status: 'active' }, [0])).toEqual({ progress: 0.75, basis: 'key-results' });
    expect(objectiveProgress({ keyResults: [], status: 'active' }, [0.2, null, 0.6]).progress).toBeCloseTo(0.4, 10);
    expect(objectiveProgress({ keyResults: [], status: 'active' }, [null])).toEqual({ progress: null, basis: null });
    expect(objectiveProgress({ keyResults: [], status: 'achieved' }, []).progress).toBe(1);
  });
});

describe('project budget', () => {
  const fx = { baseCurrency: 'EUR', rates: { USD: 0.9, GBP: 1.2 } };
  it('sums linked expenses in cents, converts via base, counts unconvertible', () => {
    const s = projectSpend({ id: 'p', budget: 1000, currency: 'EUR' }, [tx('expense', 100.1), tx('expense', 0.2), tx('expense', 100, 'USD'), tx('expense', 5, 'JPY'), tx('income', 50), tx('expense', 999, 'EUR', 'other')], fx);
    expect(s.spent).toBe(190.3);
    expect(s.income).toBe(50);
    expect(s.remaining).toBe(809.7);
    expect(s.usedPct).toBeCloseTo(0.1903, 10);
    expect(s.unconverted).toBe(1);
  });
  it('converts into a non-base project currency', () => {
    const s = projectSpend({ id: 'p', budget: null, currency: 'GBP' }, [tx('expense', 120)], fx); // 120 EUR ÷ 1.2
    expect(s.spent).toBe(100);
    expect(s.remaining).toBeNull();
    expect(s.usedPct).toBeNull();
  });
});

describe('task buckets', () => {
  it('sorts tasks into overdue / today / doing / week / later / no date / done', () => {
    const b = taskBuckets([
      task('o', { dueDate: '2026-11-29' }), task('t', { dueDate: '2026-11-30' }), task('d', { status: 'doing' }),
      task('w', { dueDate: '2026-12-07' }), task('l', { dueDate: '2026-12-08' }), task('n'), task('x', { status: 'done', dueDate: '2026-11-01' }),
      task('w0', { dueDate: '2026-12-02', priority: 'high' }), task('w1', { dueDate: '2026-12-02', priority: 'low' }),
    ], '2026-11-30');
    expect(Object.fromEntries(Object.entries(b).map(([k, v]) => [k, (v as Task[]).map((x) => x.id)]))).toEqual({
      overdue: ['o'], today: ['t'], doing: ['d'], week: ['w0', 'w1', 'w'], later: ['l'], noDate: ['n'], done: ['x'],
    });
  });
});

describe('weekly review', () => {
  it('week starts on Monday (local)', () => {
    expect(weekStart('2026-11-30')).toBe('2026-11-30'); // Monday
    expect(weekStart('2026-12-06')).toBe('2026-11-30'); // Sunday
    expect(weekStart('2027-01-01')).toBe('2026-12-28'); // across the year
  });
  it('counts facts by local date within the week', () => {
    const d = emptyData();
    const local = (y: number, m: number, day: number, h: number) => new Date(y, m - 1, day, h, 30).toISOString();
    d.tasks = [task('a', { status: 'done', doneAt: local(2026, 11, 30, 0) }), task('b', { status: 'done', doneAt: local(2026, 11, 29, 23) }), task('c', { dueDate: '2026-12-01' }), task('e', { dueDate: '2026-12-10' })];
    d.transactions = [{ ...tx('income', 300.5, 'EUR', null), date: '2026-12-01' }, { ...tx('expense', 100, 'USD', null), date: '2026-12-06' }, { ...tx('expense', 1, 'JPY', null), date: '2026-12-02' }, { ...tx('income', 9, 'EUR', null), date: '2026-12-07' }];
    d.decisions = [{ id: 'x', status: 'decided', decidedAt: local(2026, 12, 3, 12) } as never];
    const f = weekFacts(d, '2026-11-30', { baseCurrency: 'EUR', rates: { USD: 0.9 } }, '2026-12-08');
    expect(f).toMatchObject({ tasksDone: 1, tasksOpenOverdue: 1, decisionsMade: 1, income: 300.5, expense: 90, net: 210.5, unconverted: 1 });
  });
  it('extracts focus lines without bullets', () => {
    expect(focusLines('- Κλείσιμο συμφωνίας\n\n• Τιμοκατάλογος\n2) Πρόσληψη\n   ')).toEqual(['Κλείσιμο συμφωνίας', 'Τιμοκατάλογος', 'Πρόσληψη']);
  });
  it('localDate uses the device calendar', () => {
    expect(localDate(new Date(2026, 0, 2, 0, 15).toISOString())).toBe('2026-01-02');
  });
});

describe('execution references & settings', () => {
  it('deleting a project deletes its tasks and milestones, unlinks decisions and transactions', () => {
    const d = emptyData();
    d.projects = [{ id: 'p' } as never];
    d.tasks = [task('t1', { projectId: 'p' }), task('t2')];
    d.milestones = [{ id: 'm', projectId: 'p' } as never];
    d.decisions = [{ id: 'd', projectId: 'p', dealId: null } as never];
    d.transactions = [tx('expense', 5)];
    const plan = planDelete(d, 'projects', 'p', 'NOW');
    expect(plan.deletes).toEqual({ projects: ['p'], tasks: ['t1'], milestones: ['m'] });
    expect(plan.updates.decisions![0]).toMatchObject({ projectId: null });
    expect(plan.updates.transactions![0]).toMatchObject({ projectId: null });
  });
  it('deleting an objective keeps its projects', () => {
    const d = emptyData();
    d.projects = [{ id: 'p', objectiveId: 'o' } as never];
    expect(planDelete(d, 'objectives', 'o', 'NOW').updates.projects![0]).toMatchObject({ objectiveId: null });
  });
  it('validates key results and rejects bad ones', () => {
    const ok = validate('objectives', { title: 'Έσοδα', keyResults: [{ label: 'Μηνιαία έσοδα', unit: '€', start: '0', target: '10.000', current: '2.500,50' }] });
    expect(ok.ok).toBe(true);
    expect((ok.value as { keyResults: { current: number }[] }).keyResults[0].current).toBe(2500.5);
    expect(validate('objectives', { title: 'x', keyResults: [{ label: '', start: 'a' }] }).ok).toBe(false);
  });
  it('mobile tabs must be four distinct known modules', () => {
    expect(sanitizeMobileTabs(['/', '/market', '/deals', '/contacts'])).toEqual(['/', '/market', '/deals', '/contacts']);
    expect(sanitizeMobileTabs(['/', '/', '/deals', '/contacts'])).toEqual(['/', '/execution', '/finance', '/deals']);
    expect(sanitizeMobileTabs(['/', '/evil', '/deals', '/contacts'])).toEqual(['/', '/execution', '/finance', '/deals']);
    expect(sanitizeMobileTabs(undefined)).toHaveLength(4);
  });
  it('older backups restore with new fields defaulted', () => {
    const p = parseBackup({ app: 'business-os', format: 2, settings: { theme: 'dark' }, data: { decisions: [{ id: 'd', createdAt: T, updatedAt: T, title: 'Old', status: 'pending' }], transactions: [{ id: 't', createdAt: T, updatedAt: T, date: '2026-01-01', kind: 'income', amount: 5 }] } });
    expect(p.backup.data.decisions[0]).toMatchObject({ expected: '', reviewAt: null, projectId: null, dealId: null });
    expect(p.backup.data.transactions[0].projectId).toBeNull();
    expect(p.backup.settings.mobileTabs).toEqual(['/', '/execution', '/finance', '/deals']);
    expect(p.counts.tasks).toBe(0);
  });
  it('store: deleting a project removes its tasks', async () => {
    const s = new Store();
    await s.init(memoryBackend());
    const p = await s.create('projects', validate('projects', { title: 'Π' }).value as never);
    const t = await s.create('tasks', validate('tasks', { title: 'Τ', projectId: p.id }).value as never);
    await s.remove('projects', p.id);
    expect(s.get('tasks', t.id)).toBeUndefined();
  });
});
