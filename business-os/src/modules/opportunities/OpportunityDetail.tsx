import { useState } from 'react';
import { navigate, useCollection, useSettings } from '../../app/hooks';
import { ProjectForm } from '../execution/forms';
import { formatMoney, formatNumber } from '../../core/money';
import { formatDate } from '../../core/util';
import { CRITERIA, opportunityAnnualProfit, opportunityPaybackMonths, opportunityScore, scoreBand } from '../../finance/scoring';
import { Badge, Button, Empty, KV, PageHeader, Section, Sheet } from '../../ui/primitives';
import { CRITERIA_LABELS, OPPORTUNITY_STATUS } from '../../ui/labels';
import { OpportunityForm } from './OpportunityForm';
import { OpportunityMarket } from '../market/MarketDetail';
import { ScoreDial } from './OpportunitiesPage';

const BAND_LABEL = { strong: 'Ισχυρή', promising: 'Αξίζει διερεύνηση', weak: 'Αδύναμη' } as const;

export function OpportunityDetail({ id }: { id: string }) {
  const o = useCollection('opportunities').find((x) => x.id === id);
  const { scoringWeights: w } = useSettings();
  const [editing, setEditing] = useState(false);
  const [makingProject, setMakingProject] = useState(false);
  const [newProject, setNewProject] = useState(false);
  const linkedProjects = useCollection('projects').filter((p) => p.opportunityId === id);
  if (!o) return <div className="page"><PageHeader title="Δεν βρέθηκε" back={{ href: '#/opportunities', label: 'Ευκαιρίες' }} /><Empty title="Η ευκαιρία δεν υπάρχει ή διαγράφηκε." /></div>;

  const score = opportunityScore(o.ratings, w);
  const band = scoreBand(score);
  const wSum = CRITERIA.reduce((s, k) => s + Math.max(0, w[k]), 0);
  const annual = opportunityAnnualProfit(o);
  const payback = opportunityPaybackMonths(o);

  const notes: [string, string][] = [
    ['Περιγραφή', o.description],
    ['Ζήτηση αγοράς', o.marketNotes],
    ['Ανταγωνισμός', o.competitionNotes],
    ['Κίνδυνοι', o.riskNotes],
    ['Πηγές', o.sources],
  ];

  return (
    <div className="page">
      <PageHeader
        back={{ href: '#/opportunities', label: 'Ευκαιρίες' }}
        title={o.title}
        subtitle={<>{o.industry && <span>{o.industry} · </span>}<Badge>{OPPORTUNITY_STATUS[o.status]}</Badge>{o.tags.map((t) => <Badge key={t}>{t}</Badge>)}</>}
        actions={<>
          <Button icon="execution" onClick={() => setMakingProject(true)}>{linkedProjects.length ? `Έργα (${linkedProjects.length})` : 'Δημιουργία έργου'}</Button>
          <Button icon="edit" onClick={() => setEditing(true)}>Επεξεργασία</Button>
        </>}
      />

      <div className="grid-2">
        <Section title="Βαθμολογία">
          <div className="score-hero">
            <ScoreDial score={score} size={84} />
            <div>
              <p className="score-band">{band ? BAND_LABEL[band] : 'Χωρίς βάρη'}</p>
              <p className="muted small">Σταθμισμένος μέσος όρος 8 κριτηρίων, κλίμακα 0–100. Τα βάρη αλλάζουν από τις <a href="#/settings">Ρυθμίσεις</a>.</p>
            </div>
          </div>
          <div className="table-scroll"><table className="table score-table">
            <thead><tr><th>Κριτήριο</th><th className="num">Βαθμός</th><th className="num">Βάρος</th><th className="num">Συνεισφορά</th></tr></thead>
            <tbody>
              {CRITERIA.map((k) => {
                const r = o.ratings[k];
                const contrib = wSum ? (100 * Math.max(0, w[k]) * ((r - 1) / 4)) / wSum : 0;
                const maxContrib = wSum ? (100 * Math.max(0, w[k])) / wSum : 0;
                return (
                  <tr key={k}>
                    <td>{CRITERIA_LABELS[k].label}</td>
                    <td className="num"><span className="pips" aria-label={`${r} από 5`}>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= r ? 'on' : ''} />)}</span></td>
                    <td className="num">{formatNumber(wSum ? (100 * w[k]) / wSum : 0, 0)}%</td>
                    <td className="num">{formatNumber(contrib, 1)} <span className="muted">/ {formatNumber(maxContrib, 1)}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        </Section>

        <Section title="Οικονομικές εκτιμήσεις" footnote="Βασίζονται αποκλειστικά στις δικές σας εκτιμήσεις. Ετήσιο κέρδος = μηνιαία έσοδα × περιθώριο × 12. Απόσβεση = κεφάλαιο ÷ μηνιαίο κέρδος.">
          <div className="kv-list">
            <KV k="Απαιτούμενο κεφάλαιο" v={formatMoney(o.capitalRequired, o.currency)} />
            <KV k="Εκτ. μηνιαία έσοδα" v={formatMoney(o.expectedMonthlyRevenue, o.currency)} />
            <KV k="Εκτ. καθαρό περιθώριο" v={o.expectedMarginPct === null ? '—' : `${formatNumber(o.expectedMarginPct, 1)} %`} />
            <KV k="Εκτ. ετήσιο κέρδος" v={formatMoney(annual, o.currency)} strong tone={annual !== null && annual < 0 ? 'neg' : null} />
            <KV k="Απόσβεση κεφαλαίου" v={payback === null ? '—' : `${formatNumber(payback, 1)} μήνες`} strong />
          </div>
          <p className="small"><a href="#/finance/tools/roi">Αναλυτικός υπολογισμός απόδοσης →</a></p>
        </Section>
      </div>

      <OpportunityMarket opportunityId={o.id} industryId={o.industryId} />

      <Section title="Ανάλυση">
        <div className="notes">
          {notes.map(([k, v]) => (
            <div key={k} className="note">
              <h3>{k}</h3>
              {v ? <p className="pre">{v}</p> : <p className="muted">Δεν έχει συμπληρωθεί.</p>}
            </div>
          ))}
        </div>
        <p className="footnote">Δημιουργήθηκε {formatDate(o.createdAt.slice(0, 10))} · Ενημερώθηκε {formatDate(o.updatedAt.slice(0, 10))}</p>
      </Section>
      {editing && <OpportunityForm editing={o} onClose={() => setEditing(false)} />}
      {makingProject && linkedProjects.length > 0 && (
        <Sheet open onClose={() => setMakingProject(false)} title="Έργα από αυτή την ευκαιρία" footer={<><Button onClick={() => setMakingProject(false)}>Κλείσιμο</Button><Button variant="primary" icon="plus" onClick={() => { setMakingProject(false); setNewProject(true); }}>Νέο έργο</Button></>}>
          <ul className="list">{linkedProjects.map((p) => <li key={p.id} className="row"><a className="row-main" href={`#/execution/projects/${p.id}`}><span className="row-title">{p.title}</span></a></li>)}</ul>
        </Sheet>
      )}
      {((makingProject && linkedProjects.length === 0) || newProject) && (
        <ProjectForm editing={null} preset={{ title: o.title, opportunityId: o.id, description: o.description, currency: o.currency, budget: o.capitalRequired }} onClose={() => { setMakingProject(false); setNewProject(false); }} onSaved={(p) => navigate(`/execution/projects/${p.id}`)} />
      )}
    </div>
  );
}
