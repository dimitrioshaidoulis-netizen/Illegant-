import { useState } from 'react';
import { store } from '../../core/store';
import { formatPercent } from '../../core/money';
import { relativeDay, todayIso } from '../../core/util';
import type { Task } from '../../core/types';
import { Badge, toast, toastError } from '../../ui/primitives';
import { Icon } from '../../ui/icons';
import { HEALTH, PRIORITY } from '../../ui/labels';
import type { Health } from '../../execution/progress';

export function ProgressBar({ value, label, expected }: { value: number | null; label: string; expected?: number | null }) {
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value === null ? undefined : Math.round(value * 100)}>
      <div className="progress-track">
        {value !== null && <div className="progress-fill" style={{ width: `${Math.max(value * 100, value > 0 ? 2 : 0)}%` }} />}
        {expected !== null && expected !== undefined && <div className="progress-expected" style={{ left: `${expected * 100}%` }} title={`Αναμενόμενο βάσει χρόνου: ${formatPercent(expected, 0)}`} />}
      </div>
      <span className="progress-num">{value === null ? '—' : formatPercent(value, 0)}</span>
    </div>
  );
}

export function HealthBadge({ health }: { health: Health }) {
  const [label, tone] = HEALTH[health];
  return <Badge tone={tone}>{label}</Badge>;
}

/** Marks a task done (with timestamp) or reopens it. */
export async function toggleTask(t: Task): Promise<void> {
  try {
    const done = t.status !== 'done';
    await store.update('tasks', t.id, { status: done ? 'done' : 'todo', doneAt: done ? new Date().toISOString() : null });
    if (done) toast('Ολοκληρώθηκε');
  } catch (e) {
    toastError(e);
  }
}

export function TaskRow({ t, onOpen, showProject = true }: { t: Task; onOpen: () => void; showProject?: boolean }) {
  const today = todayIso();
  const project = showProject ? store.get('projects', t.projectId) : undefined;
  const done = t.status === 'done';
  const sub = [
    t.dueDate ? <span key="d" className={!done && t.dueDate < today ? 'tone-neg' : !done && t.dueDate === today ? 'tone-warn' : ''}>{relativeDay(t.dueDate, today)}</span> : null,
    project ? <span key="p">{project.title}</span> : null,
    t.status === 'doing' ? <span key="s">Σε εξέλιξη</span> : null,
  ].filter(Boolean);
  return (
    <li className={`row ${done ? 'is-done' : ''}`}>
      <button className="check" aria-label={done ? `Επαναφορά: ${t.title}` : `Ολοκλήρωση: ${t.title}`} aria-pressed={done} onClick={() => toggleTask(t)}>
        <Icon name={done ? 'checkCircle' : 'circle'} />
      </button>
      <button className="row-main" onClick={onOpen}>
        <span className="row-text">
          <span className="row-title">{t.priority === 'high' && !done && <span className="prio-dot" aria-label={`Προτεραιότητα ${PRIORITY.high}`} />}{t.title}</span>
          {sub.length > 0 && <span className="row-sub">{sub.flatMap((x, i) => (i ? [<span key={'s' + i}> · </span>, x] : [x]))}</span>}
        </span>
      </button>
    </li>
  );
}

/** One-line capture: type and press Enter. */
export function QuickAddTask({ projectId = null, dueDate = null, placeholder = 'Νέα εργασία…' }: { projectId?: string | null; dueDate?: string | null; placeholder?: string }) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const add = async () => {
    const t = title.trim();
    if (!t || busy) return;
    setBusy(true);
    try {
      await store.create('tasks', { title: t, projectId, status: 'todo', priority: 'normal', dueDate, notes: '', doneAt: null });
      setTitle('');
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="quick-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
      <Icon name="plus" size={18} />
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={placeholder} aria-label={placeholder} maxLength={300} enterKeyHint="done" />
      {title.trim() && <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Προσθήκη</button>}
    </form>
  );
}
