import { useMemo, useState } from 'react';
import { navigate, useCollection, useSettings } from '../../app/hooks';
import { exportCsv } from '../../app/actions';
import { formatMoney, formatPercent, sumMoney, toBase } from '../../core/money';
import { matches, relativeDay } from '../../core/util';
import { dealMetrics } from '../../finance/deal';
import type { DealStatus } from '../../core/types';
import { Badge, Button, Empty, PageHeader, SearchField, Section, Segmented, Stat } from '../../ui/primitives';
import { Icon } from '../../ui/icons';
import { DEAL_STATUS } from '../../ui/labels';
import { DealForm } from './DealForm';

type Filter = 'open' | 'closed' | 'all';
const OPEN: DealStatus[] = ['draft', 'negotiating', 'agreed'];

export function DealsPage() {
  const deals = useCollection('deals');
  const settings = useSettings();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('open');
  const [creating, setCreating] = useState(false);
  const cur = settings.baseCurrency;

  const rows = useMemo(
    () =>
      deals
        .filter((d) => (filter === 'all' ? true : filter === 'open' ? OPEN.includes(d.status) : !OPEN.includes(d.status)))
        .filter((d) => matches(q, d.title, d.product, d.tags.join(' ')))
        .map((d) => ({ d, m: dealMetrics(d) }))
        .sort((a, b) => b.d.updatedAt.localeCompare(a.d.updatedAt)),
    [deals, q, filter],
  );

  const summary = useMemo(() => {
    const conv = (amount: number, c: string) => toBase(amount, c, cur, settings.fxRates);
    const open = deals.filter((d) => OPEN.includes(d.status));
    const won = deals.filter((d) => d.status === 'completed');
    const sum = (list: typeof deals, pick: (m: ReturnType<typeof dealMetrics>) => number) => {
      const vals: number[] = [];
      let missing = 0;
      for (const d of list) {
        const x = conv(pick(dealMetrics(d)), d.currency);
        if (x === null) missing++;
        else vals.push(x);
      }
      return { v: sumMoney(vals), missing };
    };
    return { openCount: open.length, openRevenue: sum(open, (m) => m.revenue), openProfit: sum(open, (m) => m.netProfit), wonProfit: sum(won, (m) => m.netProfit), wonCount: won.length };
  }, [deals, settings]);

  return (
    <div className="page">
      <PageHeader
        title="Συμφωνίες"
        subtitle="Κοστολόγηση, κερδοφορία και διαπραγμάτευση εμπορικών συμφωνιών"
        actions={<>
          {deals.length > 0 && <Button icon="download" aria-label="Εξαγωγή CSV" onClick={() => exportCsv('deals')} />}
          <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Νέα</Button>
        </>}
      />
      {deals.length > 0 && (
        <>
          <div className="kpis kpis-4">
            <Stat label="Ανοιχτές" value={summary.openCount} />
            <Stat label="Αξία ανοιχτών" value={formatMoney(summary.openRevenue.v, cur)} />
            <Stat label="Εκτ. κέρδος ανοιχτών" value={formatMoney(summary.openProfit.v, cur)} tone={summary.openProfit.v < 0 ? 'neg' : null} />
            <Stat label="Κέρδος ολοκληρωμένων" value={formatMoney(summary.wonProfit.v, cur)} sub={`${summary.wonCount} συμφωνίες`} />
          </div>
          {summary.openRevenue.missing + summary.wonProfit.missing > 0 && <p className="footnote warn-note"><Icon name="alert" size={15} /> Συμφωνίες σε νόμισμα χωρίς ισοτιμία δεν περιλαμβάνονται στα σύνολα. <a href="#/settings">Ισοτιμίες</a></p>}
          <div className="toolbar">
            <SearchField value={q} onChange={setQ} />
            <Segmented label="Φίλτρο" size="sm" value={filter} onChange={setFilter} options={[{ value: 'open', label: 'Ανοιχτές' }, { value: 'closed', label: 'Κλειστές' }, { value: 'all', label: 'Όλες' }]} />
          </div>
        </>
      )}
      <Section>
        {deals.length === 0 ? (
          <Empty title="Καμία συμφωνία" text="Κοστολογήστε μια αγοραπωλησία: τιμές, μεταφορικά, έξοδα, προμήθειες — και δείτε αμέσως καθαρό κέρδος, περιθώριο και νεκρό σημείο." action={<Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Νέα συμφωνία</Button>} />
        ) : rows.length === 0 ? (
          <Empty title="Κανένα αποτέλεσμα" />
        ) : (
          <ul className="list">
            {rows.map(({ d, m }) => (
              <li key={d.id} className="row">
                <a className="row-main" href={`#/deals/${d.id}`}>
                  <span className="row-text">
                    <span className="row-title">{d.title}</span>
                    <span className="row-sub">
                      <Badge tone={d.status === 'completed' ? 'pos' : d.status === 'cancelled' ? 'neg' : d.status === 'agreed' ? 'accent' : 'neutral'}>{DEAL_STATUS[d.status]}</Badge>
                      {d.expectedCloseDate && OPEN.includes(d.status) && <span> · {relativeDay(d.expectedCloseDate)}</span>}
                    </span>
                  </span>
                  <span className="row-figure">
                    <span className={`amount ${m.netProfit < 0 ? 'tone-neg' : ''}`}>{formatMoney(m.netProfit, d.currency)}</span>
                    <span className="row-sub">{formatPercent(m.marginPct)}</span>
                  </span>
                  <Icon name="chevronRight" size={16} className="chev" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {creating && <DealForm editing={null} onClose={() => setCreating(false)} onSaved={(d) => navigate(`/deals/${d.id}`)} />}
    </div>
  );
}
