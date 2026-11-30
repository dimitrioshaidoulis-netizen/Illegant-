import { useCollection, useSettings } from '../../app/hooks';
import { formatMoney, formatNumber } from '../../core/money';
import { CRITERIA, opportunityAnnualProfit, opportunityPaybackMonths, opportunityScore } from '../../finance/scoring';
import { Empty, PageHeader, Section } from '../../ui/primitives';
import { CRITERIA_LABELS, OPPORTUNITY_STATUS } from '../../ui/labels';
import { ScoreDial } from './OpportunitiesPage';

/** Side-by-side comparison. The best value in each row is highlighted (higher rating = better). */
export function ComparePage({ ids }: { ids: string[] }) {
  const all = useCollection('opportunities');
  const { scoringWeights } = useSettings();
  const list = ids.map((id) => all.find((o) => o.id === id)).filter((o): o is NonNullable<typeof o> => !!o);
  if (list.length < 2)
    return (
      <div className="page">
        <PageHeader title="Σύγκριση" back={{ href: '#/opportunities', label: 'Ευκαιρίες' }} />
        <Empty title="Χρειάζονται τουλάχιστον δύο ευκαιρίες." />
      </div>
    );

  const scores = list.map((o) => opportunityScore(o.ratings, scoringWeights));
  const best = (vals: (number | null)[], higher = true) => {
    const nums = vals.filter((v): v is number => v !== null);
    if (nums.length < 2) return null;
    return higher ? Math.max(...nums) : Math.min(...nums);
  };

  const annual = list.map(opportunityAnnualProfit);
  const payback = list.map(opportunityPaybackMonths);
  const capital = list.map((o) => o.capitalRequired);
  const sameCurrency = new Set(list.map((o) => o.currency)).size === 1;

  return (
    <div className="page">
      <PageHeader title="Σύγκριση ευκαιριών" back={{ href: '#/opportunities', label: 'Ευκαιρίες' }} subtitle="Η καλύτερη τιμή κάθε γραμμής επισημαίνεται." />
      <Section>
        <div className="table-scroll">
          <table className="table compare-table">
            <thead>
              <tr>
                <th />
                {list.map((o) => <th key={o.id} className="num"><a href={`#/opportunities/${o.id}`}>{o.title}</a><div className="muted small">{OPPORTUNITY_STATUS[o.status]}</div></th>)}
              </tr>
            </thead>
            <tbody>
              <tr><th>Συνολικός βαθμός</th>{list.map((o, i) => <td key={o.id} className={`num ${scores[i] === best(scores) ? 'best' : ''}`}><ScoreDial score={scores[i]} size={38} /></td>)}</tr>
              {CRITERIA.map((k) => {
                const vals = list.map((o) => o.ratings[k]);
                const b = best(vals);
                return <tr key={k}><th>{CRITERIA_LABELS[k].label}</th>{list.map((o, i) => <td key={o.id} className={`num ${vals[i] === b ? 'best' : ''}`}>{vals[i]} / 5</td>)}</tr>;
              })}
              <tr><th>Κεφάλαιο</th>{list.map((o, i) => <td key={o.id} className={`num ${sameCurrency && capital[i] !== null && capital[i] === best(capital, false) ? 'best' : ''}`}>{formatMoney(capital[i], o.currency)}</td>)}</tr>
              <tr><th>Εκτ. ετήσιο κέρδος</th>{list.map((o, i) => <td key={o.id} className={`num ${sameCurrency && annual[i] !== null && annual[i] === best(annual) ? 'best' : ''}`}>{formatMoney(annual[i], o.currency)}</td>)}</tr>
              <tr><th>Απόσβεση</th>{list.map((o, i) => <td key={o.id} className={`num ${payback[i] !== null && payback[i] === best(payback, false) ? 'best' : ''}`}>{payback[i] === null ? '—' : `${formatNumber(payback[i], 1)} μήνες`}</td>)}</tr>
            </tbody>
          </table>
        </div>
        {!sameCurrency && <p className="footnote">Οι ευκαιρίες έχουν διαφορετικά νομίσματα· τα ποσά δεν συγκρίνονται αυτόματα.</p>}
      </Section>
    </div>
  );
}
