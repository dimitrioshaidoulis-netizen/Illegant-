import { useMemo, useState } from 'react';
import { navigate, useCollection, useSettings } from '../../app/hooks';
import { exportCsv } from '../../app/actions';
import { formatMoney, formatPercent } from '../../core/money';
import { formatDate, formatMonth, matches, todayIso } from '../../core/util';
import { categoryBreakdown, monthlySeries, periodTotals } from '../../finance/ledger';
import type { Transaction } from '../../core/types';
import { Button, Empty, PageHeader, SearchField, Section, Segmented, Stat } from '../../ui/primitives';
import { PairedBars } from '../../ui/charts';
import { Icon } from '../../ui/icons';
import { TransactionForm } from './TransactionForm';
import { Calculators } from './Calculators';

type Tab = 'overview' | 'transactions' | 'tools';

export function FinancePage({ tab, sub }: { tab?: string; sub?: string }) {
  const active: Tab = tab === 'transactions' || tab === 'tools' ? tab : 'overview';
  return (
    <div className="page">
      <PageHeader title="Οικονομικά" subtitle="Έσοδα, έξοδα, αποτελέσματα και εργαλεία ανάλυσης" />
      <div className="tabs" role="tablist" aria-label="Ενότητες οικονομικών">
        {([['overview', 'Επισκόπηση'], ['transactions', 'Κινήσεις'], ['tools', 'Εργαλεία']] as const).map(([k, l]) => (
          <a key={k} role="tab" aria-selected={active === k} className={active === k ? 'on' : ''} href={`#/finance${k === 'overview' ? '' : '/' + k}`}>{l}</a>
        ))}
      </div>
      {active === 'overview' && <Overview />}
      {active === 'transactions' && <Transactions />}
      {active === 'tools' && <Calculators kind={sub} />}
    </div>
  );
}

type Period = 'month' | 'quarter' | 'year' | 'all';

function periodRange(p: Period, today: string): [string | null, string | null, string] {
  const y = today.slice(0, 4);
  const m = Number(today.slice(5, 7));
  if (p === 'month') return [`${today.slice(0, 7)}-01`, `${today.slice(0, 7)}-31`, 'Τρέχων μήνας'];
  if (p === 'quarter') {
    const qs = Math.floor((m - 1) / 3) * 3 + 1;
    return [`${y}-${String(qs).padStart(2, '0')}-01`, `${y}-${String(qs + 2).padStart(2, '0')}-31`, `${Math.ceil(m / 3)}ο τρίμηνο ${y}`];
  }
  if (p === 'year') return [`${y}-01-01`, `${y}-12-31`, `Έτος ${y}`];
  return [null, null, 'Όλη η περίοδος'];
}

function Overview() {
  const txs = useCollection('transactions');
  const settings = useSettings();
  const [period, setPeriod] = useState<Period>('month');
  const today = todayIso();
  const fx = { baseCurrency: settings.baseCurrency, rates: settings.fxRates };
  const cur = settings.baseCurrency;
  const [from, to, label] = periodRange(period, today);
  const totals = useMemo(() => periodTotals(txs, fx, from, to), [txs, settings, period]);
  const series = useMemo(() => monthlySeries(txs, fx, today.slice(0, 7), 12), [txs, settings]);
  const expCats = useMemo(() => categoryBreakdown(txs, fx, 'expense', from, to), [txs, settings, period]);
  const incCats = useMemo(() => categoryBreakdown(txs, fx, 'income', from, to), [txs, settings, period]);

  if (!txs.length)
    return (
      <Section>
        <Empty title="Δεν υπάρχουν κινήσεις" text="Η επισκόπηση υπολογίζεται μόνο από τις κινήσεις σας. Μπορείτε να καταχωρίσετε μία-μία ή να εισαγάγετε CSV." action={<Button variant="primary" icon="plus" onClick={() => navigate('/finance/transactions')}>Καταχώριση κινήσεων</Button>} />
      </Section>
    );

  return (
    <>
      <div className="toolbar">
        <Segmented label="Περίοδος" size="sm" value={period} onChange={setPeriod} options={[{ value: 'month', label: 'Μήνας' }, { value: 'quarter', label: 'Τρίμηνο' }, { value: 'year', label: 'Έτος' }, { value: 'all', label: 'Όλα' }]} />
        <span className="muted small">{label}</span>
      </div>
      <div className="kpis kpis-4">
        <Stat label="Έσοδα" value={formatMoney(totals.income, cur)} />
        <Stat label="Έξοδα" value={formatMoney(totals.expense, cur)} />
        <Stat label="Καθαρό αποτέλεσμα" value={formatMoney(totals.net, cur)} tone={totals.net < 0 ? 'neg' : totals.net > 0 ? 'pos' : null} />
        <Stat label="Περιθώριο" value={formatPercent(totals.marginPct)} sub="Αποτέλεσμα ÷ έσοδα" />
      </div>
      {totals.unconverted > 0 && <p className="footnote warn-note"><Icon name="alert" size={15} /> {totals.unconverted} κινήσεις σε ξένο νόμισμα εξαιρέθηκαν (λείπει ισοτιμία). <a href="#/settings">Ορισμός ισοτιμιών</a></p>}

      <Section title="Τελευταίοι 12 μήνες">
        <PairedBars data={series.map((s) => ({ label: formatMonth(s.month), a: s.income, b: s.expense }))} aLabel="Έσοδα" bLabel="Έξοδα" currency={cur} />
        <details className="disclosure">
          <summary>Πίνακας δεδομένων</summary>
          <div className="table-scroll">
            <table className="table">
              <thead><tr><th>Μήνας</th><th className="num">Έσοδα</th><th className="num">Έξοδα</th><th className="num">Καθαρό</th></tr></thead>
              <tbody>
                {series.map((s) => (
                  <tr key={s.month}><td>{s.month}</td><td className="num">{formatMoney(s.income, cur)}</td><td className="num">{formatMoney(s.expense, cur)}</td><td className={`num ${s.net < 0 ? 'tone-neg' : ''}`}>{formatMoney(s.net, cur)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Section>

      <div className="grid-2">
        <CategoryList title="Έξοδα ανά κατηγορία" rows={expCats} cur={cur} />
        <CategoryList title="Έσοδα ανά κατηγορία" rows={incCats} cur={cur} />
      </div>
    </>
  );
}

function CategoryList({ title, rows, cur }: { title: string; rows: { category: string; total: number; share: number }[]; cur: string }) {
  return (
    <Section title={title}>
      {rows.length === 0 ? <Empty title="Καμία κίνηση στην περίοδο" /> : (
        <ul className="bars">
          {rows.slice(0, 10).map((r) => (
            <li key={r.category}>
              <div className="bars-head"><span>{r.category}</span><span className="num">{formatMoney(r.total, cur)} <span className="muted">{formatPercent(r.share, 0)}</span></span></div>
              <div className="bars-track"><div className="bars-fill" style={{ width: `${Math.max(1, r.share * 100)}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Transactions() {
  const txs = useCollection('transactions');
  const settings = useSettings();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'all' | 'income' | 'expense'>('all');
  const [month, setMonth] = useState<string>('all');
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null);
  const months = useMemo(() => [...new Set(txs.map((t) => t.date.slice(0, 7)))].sort().reverse(), [txs]);
  const rows = useMemo(
    () =>
      txs
        .filter((t) => kind === 'all' || t.kind === kind)
        .filter((t) => month === 'all' || t.date.startsWith(month))
        .filter((t) => matches(q, t.description, t.category))
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [txs, q, kind, month],
  );
  const fx = { baseCurrency: settings.baseCurrency, rates: settings.fxRates };
  const totals = periodTotals(rows, fx);

  return (
    <>
      <div className="toolbar">
        <SearchField value={q} onChange={setQ} />
        <Segmented label="Τύπος" size="sm" value={kind} onChange={setKind} options={[{ value: 'all', label: 'Όλες' }, { value: 'income', label: 'Έσοδα' }, { value: 'expense', label: 'Έξοδα' }]} />
        {months.length > 0 && (
          <div className="select-wrap sm">
            <select className="input select" aria-label="Μήνας" value={month} onChange={(e) => setMonth(e.target.value)}>
              <option value="all">Όλοι οι μήνες</option>
              {months.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        )}
        <span className="spacer" />
        {txs.length > 0 && <Button icon="download" aria-label="Εξαγωγή CSV" onClick={() => exportCsv('transactions', 'excel-gr', rows)} />}
        <Button variant="primary" icon="plus" onClick={() => setEditing('new')}>Κίνηση</Button>
      </div>
      <Section footnote={rows.length ? `${rows.length} κινήσεις · Έσοδα ${formatMoney(totals.income, settings.baseCurrency)} · Έξοδα ${formatMoney(totals.expense, settings.baseCurrency)} · Καθαρό ${formatMoney(totals.net, settings.baseCurrency)}` : undefined}>
        {txs.length === 0 ? (
          <Empty title="Καμία κίνηση" text="Καταχωρήστε το πρώτο σας έσοδο ή έξοδο." action={<Button variant="primary" icon="plus" onClick={() => setEditing('new')}>Νέα κίνηση</Button>} />
        ) : rows.length === 0 ? (
          <Empty title="Κανένα αποτέλεσμα" />
        ) : (
          <ul className="list">
            {rows.map((t) => (
              <li key={t.id} className="row">
                <button className="row-main" onClick={() => setEditing(t)}>
                  <span className="row-text">
                    <span className="row-title">{t.description || t.category || (t.kind === 'income' ? 'Έσοδο' : 'Έξοδο')}</span>
                    <span className="row-sub">{formatDate(t.date)}{t.category && t.description ? ` · ${t.category}` : ''}</span>
                  </span>
                  <span className={`amount ${t.kind === 'income' ? 'tone-pos' : ''}`}>{t.kind === 'income' ? '+' : '−'}{formatMoney(t.amount, t.currency)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {editing && <TransactionForm editing={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}
