import { useMemo, useState } from 'react';
import { navigate, useCollection, useSettings } from '../../app/hooks';
import { exportCsv } from '../../app/actions';
import { formatMoney, formatNumber, formatPercent, parseNumber } from '../../core/money';
import { countReferrers } from '../../core/references';
import { store } from '../../core/store';
import { formatDate, matches, todayIso } from '../../core/util';
import type { Industry, MarketInsight, ResearchSource } from '../../core/types';
import { evidenceQuality, landscape, latestPrices, priceItems, pricePosition, priceStats } from '../../market/analysis';
import { Badge, Button, Empty, KV, NumberInput, PageHeader, SearchField, Section, Segmented, Stat, TextInput } from '../../ui/primitives';
import { Icon } from '../../ui/icons';
import { INDUSTRY_STATUS, POSITIONING, SOURCE_KIND } from '../../ui/labels';
import { CompetitorForm, IndustryForm, InsightForm, SourceForm } from './forms';
import { Freshness, InsightRow, Pips, PositioningMap } from './shared';

const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const TABS = [
  ['', 'Επισκόπηση'],
  ['industries', 'Κλάδοι'],
  ['competitors', 'Ανταγωνιστές'],
  ['prices', 'Τιμές'],
  ['insights', 'Τάσεις & ευρήματα'],
  ['sources', 'Πηγές'],
] as const;

export function MarketPage({ tab }: { tab?: string }) {
  const active = TABS.some(([k]) => k === tab) ? tab! : '';
  return (
    <div className="page">
      <PageHeader title="Αγορά" subtitle="Κλάδοι, ανταγωνισμός, τιμές, τάσεις — τεκμηριωμένα με τις δικές σας πηγές" />
      <div className="tabs" role="tablist" aria-label="Ενότητες αγοράς">
        {TABS.map(([k, l]) => (
          <a key={k} role="tab" aria-selected={active === k} className={active === k ? 'on' : ''} href={`#/market${k ? '/' + k : ''}`}>{l}</a>
        ))}
      </div>
      {active === '' && <Overview />}
      {active === 'industries' && <Industries />}
      {active === 'competitors' && <Competitors />}
      {active === 'prices' && <Prices />}
      {active === 'insights' && <Insights />}
      {active === 'sources' && <Sources />}
    </div>
  );
}

/* ---------------- Overview ---------------- */

function Overview() {
  const industries = useCollection('industries');
  const competitors = useCollection('competitors');
  const insights = useCollection('insights');
  const sources = useCollection('sources');
  const [editing, setEditing] = useState<MarketInsight | null>(null);
  const today = todayIso();
  const q = useMemo(() => evidenceQuality(insights, sources, competitors, today), [insights, sources, competitors, today]);
  const l = useMemo(() => landscape(competitors), [competitors]);

  if (industries.length + competitors.length + insights.length + sources.length === 0)
    return (
      <Section className="onboard">
        <h2 className="onboard-title">Έρευνα αγοράς με τεκμηρίωση</h2>
        <p className="muted">Η εφαρμογή δεν αντλεί και δεν επινοεί στοιχεία αγοράς. Οργανώνει όσα βρίσκετε εσείς και δείχνει πόσο καλά τεκμηριωμένα είναι.</p>
        <ol className="steps">
          <li><a href="#/market/sources">Καταχωρήστε πηγές</a> — εκθέσεις, στατιστικά, ιστότοπους, συνεντεύξεις — με βαθμό αξιοπιστίας.</li>
          <li><a href="#/market/industries">Περιγράψτε τους κλάδους</a> που εξετάζετε.</li>
          <li><a href="#/market/competitors">Καταγράψτε ανταγωνιστές</a> και τις τιμές τους με ημερομηνία.</li>
          <li><a href="#/market/insights">Σημειώστε τάσεις και ευρήματα</a> με τις πηγές τους και συνδέστε τα με ευκαιρίες.</li>
        </ol>
      </Section>
    );

  const unsourced = insights.filter((i) => q.unsourcedIds.includes(i.id));
  const stale = insights.filter((i) => q.staleIds.includes(i.id));
  const important = [...insights].sort((a, b) => b.impact - a.impact || b.observedAt.localeCompare(a.observedAt)).slice(0, 5);

  return (
    <>
      <div className="kpis kpis-4">
        <Stat label="Κλάδοι" value={industries.length} sub={`${industries.filter((i) => i.status === 'active').length} με δραστηριοποίηση`} />
        <Stat label="Ανταγωνιστές" value={competitors.length} sub={l.highThreat ? `${l.highThreat} υψηλής απειλής` : 'Κανένας υψηλής απειλής'} />
        <Stat label="Τάσεις & ευρήματα" value={insights.length} sub={pl(insights.filter((i) => i.kind === 'trend').length, 'τάση', 'τάσεις')} />
        <Stat label="Πηγές" value={sources.length} sub={q.avgReliability !== null ? `Μέση αξιοπιστία ${formatNumber(q.avgReliability, 1)}/5` : 'Καμία δεν χρησιμοποιείται'} />
      </div>

      <div className="grid-2">
        <Section title="Ποιότητα τεκμηρίωσης" footnote="Τεκμηριωμένο = παραπέμπει σε τουλάχιστον μία υπαρκτή πηγή. Παλαιό = καταγράφηκε πριν από περισσότερους από 12 μήνες. Η μέση αξιοπιστία αφορά τις πηγές που χρησιμοποιούνται.">
          <div className="kv-list">
            <KV k="Τεκμηριωμένα ευρήματα" v={q.total ? `${q.sourced} / ${q.total} (${formatPercent(q.sourcedShare, 0)})` : '—'} strong tone={q.sourcedShare !== null && q.sourcedShare < 1 ? null : 'pos'} />
            <KV k="Χωρίς πηγή" v={q.total - q.sourced} tone={q.total - q.sourced ? 'neg' : null} />
            <KV k="Παλαιά (> 12 μήνες)" v={q.stale} />
            <KV k="Πηγές που δεν χρησιμοποιούνται" v={q.unusedSources} />
          </div>
          {(unsourced.length > 0 || stale.length > 0) && (
            <details className="disclosure">
              <summary>Χρειάζονται προσοχή ({new Set([...unsourced, ...stale]).size})</summary>
              <ul className="list compact">
                {[...new Set([...unsourced, ...stale])].map((i) => <InsightRow key={i.id} i={i} onOpen={() => setEditing(i)} />)}
              </ul>
            </details>
          )}
        </Section>

        <Section title="Σημαντικότερα ευρήματα" action={<a className="link-sm" href="#/market/insights">Όλα</a>}>
          {important.length ? <ul className="list">{important.map((i) => <InsightRow key={i.id} i={i} onOpen={() => setEditing(i)} />)}</ul> : <Empty title="Καμία τάση ή εύρημα" />}
        </Section>
      </div>

      {competitors.length > 0 && (
        <Section title="Χάρτης ανταγωνισμού" footnote="Στήλες: τοποθέτηση τιμής. Γραμμές: επίπεδο απειλής όπως το έχετε αξιολογήσει.">
          <PositioningMap competitors={competitors} />
        </Section>
      )}
      {editing && <InsightForm editing={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/* ---------------- Industries ---------------- */

function Industries() {
  const industries = useCollection('industries');
  const competitors = useCollection('competitors');
  const insights = useCollection('insights');
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState('');
  const rows = industries.filter((i) => matches(q, i.name, i.summary, i.tags.join(' '))).sort((a, b) => a.name.localeCompare(b.name, 'el'));
  return (
    <>
      <div className="toolbar">
        {industries.length > 0 && <SearchField value={q} onChange={setQ} />}
        <span className="spacer" />
        {industries.length > 0 && <Button icon="download" aria-label="Εξαγωγή CSV" onClick={() => exportCsv('industries')} />}
        <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Κλάδος</Button>
      </div>
      <Section>
        {industries.length === 0 ? (
          <Empty title="Κανένας κλάδος" text="Περιγράψτε κάθε κλάδο που εξετάζετε: πελάτες, μέγεθος, ανάπτυξη, κανονισμούς — με παραπομπή στις πηγές σας." action={<Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Νέος κλάδος</Button>} />
        ) : (
          <ul className="list">
            {rows.map((i) => {
              const nc = competitors.filter((c) => c.industryId === i.id).length;
              const ni = insights.filter((x) => x.industryId === i.id).length;
              return (
                <li key={i.id} className="row">
                  <a className="row-main" href={`#/market/industries/${i.id}`}>
                    <span className="row-text">
                      <span className="row-title">{i.name}</span>
                      <span className="row-sub">{pl(nc, 'ανταγωνιστής', 'ανταγωνιστές')} · {pl(ni, 'τάση / εύρημα', 'τάσεις & ευρήματα')}</span>
                    </span>
                    <Badge tone={i.status === 'active' ? 'pos' : i.status === 'archived' ? 'neutral' : 'accent'}>{INDUSTRY_STATUS[i.status]}</Badge>
                    <Icon name="chevronRight" size={16} className="chev" />
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
      {creating && <IndustryForm editing={null} onClose={() => setCreating(false)} onSaved={(i: Industry) => navigate(`/market/industries/${i.id}`)} />}
    </>
  );
}

/* ---------------- Competitors ---------------- */

function Competitors() {
  const competitors = useCollection('competitors');
  const industries = useCollection('industries');
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState('');
  const [industry, setIndustry] = useState('all');
  const rows = competitors
    .filter((c) => industry === 'all' || c.industryId === industry || (industry === 'none' && !c.industryId))
    .filter((c) => matches(q, c.name, c.offering, c.city, c.country, c.tags.join(' '), c.channels.join(' ')))
    .sort((a, b) => b.threatLevel - a.threatLevel || a.name.localeCompare(b.name, 'el'));
  return (
    <>
      <div className="toolbar">
        {competitors.length > 0 && <SearchField value={q} onChange={setQ} />}
        {industries.length > 0 && competitors.length > 0 && (
          <div className="select-wrap sm">
            <select className="input select" aria-label="Κλάδος" value={industry} onChange={(e) => setIndustry(e.target.value)}>
              <option value="all">Όλοι οι κλάδοι</option>
              {industries.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              <option value="none">Χωρίς κλάδο</option>
            </select>
          </div>
        )}
        <span className="spacer" />
        {competitors.length > 0 && <Button icon="download" aria-label="Εξαγωγή CSV" onClick={() => exportCsv('competitors')} />}
        <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Ανταγωνιστής</Button>
      </div>
      <Section>
        {competitors.length === 0 ? (
          <Empty title="Κανένας ανταγωνιστής" text="Καταγράψτε ποιος πουλά τι, σε ποια τιμή, μέσα από ποια κανάλια, και πόσο σας απειλεί." action={<Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Νέος ανταγωνιστής</Button>} />
        ) : rows.length === 0 ? (
          <Empty title="Κανένα αποτέλεσμα" />
        ) : (
          <ul className="list">
            {rows.map((c) => (
              <li key={c.id} className="row">
                <a className="row-main" href={`#/market/competitors/${c.id}`}>
                  <span className="row-text">
                    <span className="row-title">{c.name}</span>
                    <span className="row-sub">{[POSITIONING[c.positioning], industries.find((i) => i.id === c.industryId)?.name, c.prices.length ? pl(c.prices.length, 'τιμή', 'τιμές') : null].filter(Boolean).join(' · ')}</span>
                  </span>
                  <Pips n={c.threatLevel} label="Απειλή" tone="risk" />
                  <Icon name="chevronRight" size={16} className="chev" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {creating && <CompetitorForm editing={null} onClose={() => setCreating(false)} onSaved={(c) => navigate(`/market/competitors/${c.id}`)} />}
    </>
  );
}

/* ---------------- Price benchmark ---------------- */

const BAND_TEXT = {
  'below-range': 'Φθηνότερη από όλους τους καταγεγραμμένους ανταγωνιστές',
  lower: 'Στο φθηνότερο τεταρτημόριο',
  middle: 'Στο μεσαίο 50 % της αγοράς',
  upper: 'Στο ακριβότερο τεταρτημόριο',
  'above-range': 'Ακριβότερη από όλους τους καταγεγραμμένους ανταγωνιστές',
} as const;

function Prices() {
  const competitors = useCollection('competitors');
  const settings = useSettings();
  const cur = settings.baseCurrency;
  const items = useMemo(() => priceItems(competitors), [competitors]);
  const [item, setItem] = useState(() => items[0]?.item ?? '');
  const [basis, setBasis] = useState<'net' | 'gross'>('gross');
  const [vat, setVat] = useState('24');
  const [mine, setMine] = useState('');
  const vatRate = (parseNumber(vat) ?? 0) / 100;
  const { rows, unconverted } = useMemo(() => latestPrices(competitors, item, { baseCurrency: cur, rates: settings.fxRates }, { basis, vatRate }), [competitors, item, basis, vatRate, settings]);
  const values = rows.map((r) => r.value);
  const s = priceStats(values);
  const my = parseNumber(mine);
  const pos = my !== null && s.count ? pricePosition(my, values) : null;

  if (!items.length)
    return (
      <Section>
        <Empty title="Δεν υπάρχουν καταγεγραμμένες τιμές" text="Ανοίξτε έναν ανταγωνιστή και καταγράψτε τιμές με ημερομηνία και πηγή. Εδώ θα συγκρίνονται μεταξύ τους και με τη δική σας τιμή." action={<Button onClick={() => navigate('/market/competitors')}>Ανταγωνιστές</Button>} />
      </Section>
    );

  const lo = Math.min(...values, my ?? Infinity);
  const hi = Math.max(...values, my ?? -Infinity);
  const pct = (x: number) => (hi === lo ? 50 : ((x - lo) / (hi - lo)) * 100);

  return (
    <div className="calc">
      <Section title="Σύγκριση" className="calc-inputs">
        <div className="form">
          <TextInput label="Προϊόν / υπηρεσία" value={item} onChange={setItem} hint="Ταιριάζει με όσες καταγραφές περιέχουν το κείμενο (χωρίς τόνους / κεφαλαία)." />
          <div className="chips">
            {items.slice(0, 12).map((i) => <button type="button" key={i.item} className={`chip ${item === i.item ? 'on' : ''}`} onClick={() => setItem(i.item)}>{i.item} <span className="muted">{i.count}</span></button>)}
          </div>
          <div className="field">
            <span className="field-label">Βάση σύγκρισης</span>
            <Segmented label="Βάση σύγκρισης" value={basis} onChange={setBasis} options={[{ value: 'gross', label: 'Με ΦΠΑ' }, { value: 'net', label: 'Χωρίς ΦΠΑ' }]} />
          </div>
          <div className="form-row">
            <NumberInput label="ΦΠΑ για μετατροπή" suffix="%" value={vat} onChange={setVat} hint="Ελέγξτε τον συντελεστή του προϊόντος" />
            <NumberInput label="Η δική μου τιμή" suffix={cur} value={mine} onChange={setMine} placeholder="προαιρετικό" />
          </div>
        </div>
      </Section>
      <div className="calc-results">
        <Section title="Αποτελέσματα" footnote={`Τελευταία τιμή κάθε ανταγωνιστή, σε ${cur}, ${basis === 'gross' ? 'με' : 'χωρίς'} ΦΠΑ.${unconverted ? ` ${unconverted} εξαιρέθηκαν (λείπει ισοτιμία).` : ''}`}>
          {!s.count ? <Empty title="Καμία τιμή για αυτή την αναζήτηση" /> : (
            <>
              <div className="card range-card"><div className="range" aria-hidden="true">
                <div className="range-track" />
                <div className="range-iqr" style={{ left: `${pct(s.p25!)}%`, width: `${Math.max(0.5, pct(s.p75!) - pct(s.p25!))}%` }} />
                <div className="range-median" style={{ left: `${pct(s.median!)}%` }} />
                {values.map((v, i) => <span key={i} className="range-dot" style={{ left: `${pct(v)}%` }} />)}
                {my !== null && <span className="range-mine" style={{ left: `${pct(my)}%` }}><span>Εγώ</span></span>}
              </div></div>
              <div className="kv-list">
                <KV k="Ανταγωνιστές με τιμή" v={s.count} />
                <KV k="Ελάχιστη" v={formatMoney(s.min, cur)} />
                <KV k="Κάτω τεταρτημόριο (25 %)" v={formatMoney(s.p25, cur)} />
                <KV k="Διάμεσος" v={formatMoney(s.median, cur)} strong />
                <KV k="Άνω τεταρτημόριο (75 %)" v={formatMoney(s.p75, cur)} />
                <KV k="Μέγιστη" v={formatMoney(s.max, cur)} />
                {pos && <KV k="Η τιμή μου έναντι διαμέσου" v={formatPercent(pos.vsMedianPct, 1)} strong tone={null} />}
              </div>
              {pos && <p className="callout callout-info">{BAND_TEXT[pos.band!]} · {pos.cheaperThanMe} φθηνότεροι, {pos.dearerThanMe} ακριβότεροι από εσάς.</p>}
              {s.count < 3 && <p className="footnote warn-note"><Icon name="alert" size={15} /> Λιγότερες από 3 τιμές — το δείγμα είναι πολύ μικρό για συμπεράσματα.</p>}
              <div className="table-scroll">
                <table className="table">
                  <thead><tr><th>Ανταγωνιστής</th><th>Ημ/νία</th><th className="num">Καταγραφή</th><th className="num">Σύγκριση</th></tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.competitorId}>
                        <td><a href={`#/market/competitors/${r.competitorId}`}>{r.competitor}</a><div className="muted small">{r.item} · {POSITIONING[r.positioning]}</div></td>
                        <td>{formatDate(r.date, { short: true })}{r.date && <Freshness date={r.date} />}</td>
                        <td className="num">{formatMoney(r.original, r.currency)}<div className="muted small">{r.vatIncluded ? 'με ΦΠΑ' : 'χωρίς ΦΠΑ'}</div></td>
                        <td className="num">{formatMoney(r.value, cur)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Section>
        <details className="disclosure formula">
          <summary>Πώς υπολογίζεται</summary>
          <ul className="formula-body">
            <li>Για κάθε ανταγωνιστή χρησιμοποιείται η πιο πρόσφατη τιμή που ταιριάζει.</li>
            <li>Μετατροπή νομίσματος με τις δικές σας ισοτιμίες· χωρίς ισοτιμία η τιμή εξαιρείται.</li>
            <li>Χωρίς ΦΠΑ = τιμή ÷ (1 + ΦΠΑ) · Με ΦΠΑ = τιμή × (1 + ΦΠΑ), μόνο όπου χρειάζεται μετατροπή.</li>
            <li>Τεταρτημόρια με γραμμική παρεμβολή (όπως το PERCENTILE.INC του Excel).</li>
            <li>Η τιμή μου έναντι διαμέσου = (δική μου − διάμεσος) ÷ διάμεσος.</li>
          </ul>
        </details>
      </div>
    </div>
  );
}

/* ---------------- Insights ---------------- */

function Insights() {
  const insights = useCollection('insights');
  const sources = useCollection('sources');
  const [kind, setKind] = useState<'all' | 'trend' | 'insight' | 'unsourced'>('all');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<MarketInsight | 'new' | null>(null);
  const srcIds = new Set(sources.map((s) => s.id));
  const rows = insights
    .filter((i) => (kind === 'all' ? true : kind === 'unsourced' ? !i.sourceIds.some((id) => srcIds.has(id)) : i.kind === kind))
    .filter((i) => matches(q, i.title, i.detail, i.tags.join(' ')))
    .sort((a, b) => b.observedAt.localeCompare(a.observedAt));
  return (
    <>
      <div className="toolbar">
        {insights.length > 0 && <SearchField value={q} onChange={setQ} />}
        {insights.length > 0 && <Segmented label="Φίλτρο" size="sm" value={kind} onChange={setKind} options={[{ value: 'all', label: 'Όλα' }, { value: 'trend', label: 'Τάσεις' }, { value: 'insight', label: 'Ευρήματα' }, { value: 'unsourced', label: 'Χωρίς πηγή' }]} />}
        <span className="spacer" />
        {insights.length > 0 && <Button icon="download" aria-label="Εξαγωγή CSV" onClick={() => exportCsv('insights')} />}
        <Button variant="primary" icon="plus" onClick={() => setEditing('new')}>Νέο</Button>
      </div>
      <Section>
        {insights.length === 0 ? (
          <Empty title="Καμία τάση ή εύρημα" text="Καταγράψτε τι μαθαίνετε για την αγορά — με ημερομηνία, βεβαιότητα και πηγές — και συνδέστε το με ευκαιρίες και ανταγωνιστές." action={<Button variant="primary" icon="plus" onClick={() => setEditing('new')}>Νέα τάση ή εύρημα</Button>} />
        ) : rows.length === 0 ? (
          <Empty title="Κανένα αποτέλεσμα" />
        ) : (
          <ul className="list">{rows.map((i) => <InsightRow key={i.id} i={i} onOpen={() => setEditing(i)} />)}</ul>
        )}
      </Section>
      {editing && <InsightForm editing={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/* ---------------- Sources ---------------- */

function Sources() {
  const sources = useCollection('sources');
  const [editing, setEditing] = useState<ResearchSource | 'new' | null>(null);
  const [q, setQ] = useState('');
  const data = store.snapshot().data;
  const rows = sources.filter((s) => matches(q, s.title, s.publisher, s.notes)).sort((a, b) => b.reliability - a.reliability || a.title.localeCompare(b.title, 'el'));
  return (
    <>
      <div className="toolbar">
        {sources.length > 0 && <SearchField value={q} onChange={setQ} />}
        <span className="spacer" />
        {sources.length > 0 && <Button icon="download" aria-label="Εξαγωγή CSV" onClick={() => exportCsv('sources')} />}
        <Button variant="primary" icon="plus" onClick={() => setEditing('new')}>Πηγή</Button>
      </div>
      <Section footnote={sources.length ? 'Οι σύνδεσμοι ανοίγουν σε νέα καρτέλα. Η εφαρμογή δεν επικοινωνεί με αυτούς τους ιστότοπους.' : undefined}>
        {sources.length === 0 ? (
          <Empty title="Καμία πηγή" text="Κάθε στοιχείο αγοράς πρέπει να έχει προέλευση. Καταχωρήστε εκθέσεις, στατιστικά, άρθρα, συνεντεύξεις ή δικές σας παρατηρήσεις." action={<Button variant="primary" icon="plus" onClick={() => setEditing('new')}>Νέα πηγή</Button>} />
        ) : rows.length === 0 ? (
          <Empty title="Κανένα αποτέλεσμα" />
        ) : (
          <ul className="list">
            {rows.map((s) => {
              const used = countReferrers(data, 'sources', s.id);
              return (
                <li key={s.id} className="row">
                  <button className="row-main" onClick={() => setEditing(s)}>
                    <span className="row-text">
                      <span className="row-title">{s.title}</span>
                      <span className="row-sub">{[SOURCE_KIND[s.kind], s.publisher, s.publishedAt ? formatDate(s.publishedAt) : null].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className="row-figure">
                      <Pips n={s.reliability} label="Αξιοπιστία" />
                      <span className="row-sub">{used ? `σε ${pl(used, 'εγγραφή', 'εγγραφές')}` : 'αχρησιμοποίητη'}</span>
                    </span>
                  </button>
                  {s.url && <a className="btn btn-plain btn-sm btn-icon" href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`Άνοιγμα: ${s.title}`}><Icon name="external" size={16} /></a>}
                </li>
              );
            })}
          </ul>
        )}
      </Section>
      {editing && <SourceForm editing={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}
