import { useCollection } from '../../app/hooks';
import { formatDate, todayIso } from '../../core/util';
import type { Competitor, MarketInsight, Positioning } from '../../core/types';
import { isStale, POSITIONS } from '../../market/analysis';
import { Badge } from '../../ui/primitives';
import { CONFIDENCE, DIRECTION, INSIGHT_KIND, POSITIONING, SOURCE_KIND } from '../../ui/labels';

export function Pips({ n, label, tone }: { n: number; label: string; tone?: 'risk' }) {
  return (
    <span className="pips" aria-label={`${label}: ${n} από 5`} title={`${label}: ${n}/5`}>
      {[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= n ? `on ${tone ?? ''}` : ''} />)}
    </span>
  );
}

export function Freshness({ date }: { date: string | null }) {
  if (!date) return null;
  return isStale(date, todayIso()) ? <Badge tone="warn">Πάνω από 12 μήνες</Badge> : null;
}

const ARROW: Record<string, string> = { rising: '↗', stable: '→', declining: '↘' };

/** Sources cited by a record, with links and reliability. Flags uncited records. */
export function Citations({ ids, compact }: { ids: string[]; compact?: boolean }) {
  const sources = useCollection('sources');
  const list = ids.map((id) => sources.find((s) => s.id === id)).filter((s): s is NonNullable<typeof s> => !!s);
  if (!list.length) return <Badge tone="warn">Χωρίς πηγή</Badge>;
  if (compact) return <span className="muted small">{list.length === 1 ? '1 πηγή' : `${list.length} πηγές`}</span>;
  return (
    <ul className="citations">
      {list.map((s) => (
        <li key={s.id}>
          {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : <span>{s.title}</span>}
          <span className="muted small"> · {SOURCE_KIND[s.kind]}{s.publisher ? ` · ${s.publisher}` : ''}{s.publishedAt ? ` · ${formatDate(s.publishedAt)}` : ''}</span>
          <Pips n={s.reliability} label="Αξιοπιστία" />
        </li>
      ))}
    </ul>
  );
}

export function InsightRow({ i, onOpen }: { i: MarketInsight; onOpen: () => void }) {
  return (
    <li className="row">
      <button className="row-main" onClick={onOpen}>
        <span className="row-text">
          <span className="row-title">{i.kind === 'trend' && i.direction !== 'na' && <span className="trend-arrow" aria-label={DIRECTION[i.direction]}>{ARROW[i.direction]} </span>}{i.title}</span>
          <span className="row-sub">
            <Badge tone={i.kind === 'trend' ? 'accent' : 'neutral'}>{INSIGHT_KIND[i.kind]}</Badge>
            <span>{formatDate(i.observedAt, { short: true })} · Βεβαιότητα {CONFIDENCE[i.confidence].toLowerCase()}</span>
          </span>
        </span>
        <span className="row-figure">
          <Citations ids={i.sourceIds} compact />
          <Freshness date={i.observedAt} />
        </span>
      </button>
    </li>
  );
}

/** Competitors arranged by price positioning (columns) and threat (rows). */
export function PositioningMap({ competitors }: { competitors: Competitor[] }) {
  const cols: Positioning[] = POSITIONS.filter((p) => p !== 'unknown' || competitors.some((c) => c.positioning === 'unknown'));
  const rows: [string, (t: number) => boolean][] = [['Υψηλή απειλή', (t) => t >= 4], ['Μέτρια', (t) => t === 3], ['Χαμηλή', (t) => t <= 2]];
  return (
    <div className="table-scroll">
      <table className="table posmap">
        <thead>
          <tr><th /> {cols.map((c) => <th key={c}>{POSITIONING[c]}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(([label, test]) => (
            <tr key={label}>
              <th>{label}</th>
              {cols.map((p) => (
                <td key={p}>
                  <div className="posmap-cell">
                    {competitors.filter((c) => c.positioning === p && test(c.threatLevel)).map((c) => <a key={c.id} className="chip chip-link" href={`#/market/competitors/${c.id}`}>{c.name}</a>)}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
