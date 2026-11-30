import { useMemo, useState } from 'react';
import { navigate, useCollection, useSettings } from '../../app/hooks';
import { exportCsv } from '../../app/actions';
import { formatMoney } from '../../core/money';
import { matches } from '../../core/util';
import { opportunityScore, scoreBand } from '../../finance/scoring';
import type { Opportunity } from '../../core/types';
import { Badge, Button, Empty, PageHeader, SearchField, Section, Segmented } from '../../ui/primitives';
import { Icon } from '../../ui/icons';
import { OPPORTUNITY_STATUS } from '../../ui/labels';
import { OpportunityForm } from './OpportunityForm';

type Filter = 'active' | 'all' | 'closed';

export function ScoreDial({ score, size = 44 }: { score: number | null; size?: number }) {
  const band = scoreBand(score);
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  const frac = score === null ? 0 : score / 100;
  return (
    <span className={`dial dial-${band ?? 'none'}`} style={{ width: size, height: size }} aria-label={score === null ? 'Χωρίς βαθμολογία' : `Βαθμολογία ${score} από 100`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} className="dial-track" />
        <circle cx={size / 2} cy={size / 2} r={r} className="dial-fill" strokeDasharray={`${c * frac} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <span className="dial-num">{score === null ? '—' : Math.round(score)}</span>
    </span>
  );
}

export function OpportunitiesPage() {
  const opps = useCollection('opportunities');
  const settings = useSettings();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('active');
  const [sort, setSort] = useState<'score' | 'recent'>('score');
  const [creating, setCreating] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);

  const rows = useMemo(() => {
    return opps
      .filter((o) => (filter === 'all' ? true : filter === 'active' ? !['rejected', 'launched'].includes(o.status) : ['rejected', 'launched'].includes(o.status)))
      .filter((o) => matches(q, o.title, o.industry, o.description, o.tags.join(' ')))
      .map((o) => ({ o, score: opportunityScore(o.ratings, settings.scoringWeights) }))
      .sort((a, b) => (sort === 'score' ? (b.score ?? -1) - (a.score ?? -1) : b.o.updatedAt.localeCompare(a.o.updatedAt)));
  }, [opps, q, filter, sort, settings.scoringWeights]);

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 4 ? s : [...s, id]));

  return (
    <div className="page">
      <PageHeader
        title="Ευκαιρίες"
        subtitle="Βάση δεδομένων, βαθμολόγηση και σύγκριση επιχειρηματικών ευκαιριών"
        actions={
          <>
            {opps.length > 0 && <Button icon="download" aria-label="Εξαγωγή CSV" onClick={() => exportCsv('opportunities')} />}
            {opps.length > 1 && <Button icon="compare" onClick={() => { setSelecting(!selecting); setSelected([]); }}>{selecting ? 'Τέλος' : 'Σύγκριση'}</Button>}
            <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Νέα</Button>
          </>
        }
      />
      {opps.length > 0 && (
        <div className="toolbar">
          <SearchField value={q} onChange={setQ} />
          <Segmented label="Φίλτρο" size="sm" value={filter} onChange={setFilter} options={[{ value: 'active', label: 'Ενεργές' }, { value: 'all', label: 'Όλες' }, { value: 'closed', label: 'Κλειστές' }]} />
          <Segmented label="Ταξινόμηση" size="sm" value={sort} onChange={setSort} options={[{ value: 'score', label: 'Βαθμός' }, { value: 'recent', label: 'Πρόσφατες' }]} />
        </div>
      )}
      {selecting && (
        <div className="compare-bar">
          <span>Επιλέξτε 2–4 ευκαιρίες ({selected.length})</span>
          <Button variant="primary" disabled={selected.length < 2} onClick={() => navigate(`/opportunities/compare/${selected.join(',')}`)}>Σύγκριση</Button>
        </div>
      )}
      <Section>
        {opps.length === 0 ? (
          <Empty title="Δεν υπάρχουν ευκαιρίες" text="Καταγράψτε μια ιδέα και αξιολογήστε τη σε 8 κριτήρια. Η βαθμολογία υπολογίζεται με διαφανή, ρυθμιζόμενα βάρη." action={<Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Νέα ευκαιρία</Button>} />
        ) : rows.length === 0 ? (
          <Empty title="Κανένα αποτέλεσμα" />
        ) : (
          <ul className="list">
            {rows.map(({ o, score }) => (
              <OppRow key={o.id} o={o} score={score} selecting={selecting} selected={selected.includes(o.id)} onToggle={() => toggle(o.id)} />
            ))}
          </ul>
        )}
      </Section>
      {creating && <OpportunityForm editing={null} onClose={() => setCreating(false)} onSaved={(o) => navigate(`/opportunities/${o.id}`)} />}
    </div>
  );
}

function OppRow({ o, score, selecting, selected, onToggle }: { o: Opportunity; score: number | null; selecting: boolean; selected: boolean; onToggle: () => void }) {
  const inner = (
    <>
      <ScoreDial score={score} />
      <span className="row-text">
        <span className="row-title">{o.title}</span>
        <span className="row-sub">
          {[o.industry, o.capitalRequired !== null ? `Κεφάλαιο ${formatMoney(o.capitalRequired, o.currency, { compact: true })}` : null].filter(Boolean).join(' · ') || '—'}
        </span>
      </span>
      <Badge tone={o.status === 'pursuing' || o.status === 'launched' ? 'accent' : o.status === 'rejected' ? 'neg' : 'neutral'}>{OPPORTUNITY_STATUS[o.status]}</Badge>
    </>
  );
  if (selecting)
    return (
      <li className="row">
        <button className={`row-main with-lead ${selected ? 'is-selected' : ''}`} aria-pressed={selected} onClick={onToggle}>
          <Icon name={selected ? 'checkCircle' : 'circle'} />
          {inner}
        </button>
      </li>
    );
  return (
    <li className="row">
      <a className="row-main with-lead" href={`#/opportunities/${o.id}`}>
        {inner}
        <Icon name="chevronRight" size={16} className="chev" />
      </a>
    </li>
  );
}
