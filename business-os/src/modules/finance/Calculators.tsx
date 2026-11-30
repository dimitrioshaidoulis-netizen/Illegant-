/**
 * Financial calculators. Each one:
 *  - takes plain inputs (percentages are entered as percents, e.g. 24 for 24 %)
 *  - shows results AND the formula used, so every number can be checked by hand
 *  - can be saved under a name, reloaded and deleted (persisted in `calculations`)
 */
import { useMemo, useState, type ReactNode } from 'react';
import { navigate, useCollection, useSettings } from '../../app/hooks';
import { deleteRecord, numStr, saveRecord } from '../../app/actions';
import { formatMoney, formatNumber, formatPercent, parseNumber } from '../../core/money';
import { todayIso } from '../../core/util';
import { analyseScenarios, breakEven, priceForMargin, priceForMarkup, profitAndMargin, projectCashFlow, roi, simulatePricing } from '../../finance/calc';
import { trailingAverages } from '../../finance/ledger';
import type { CalculatorKind, SavedCalculation } from '../../core/types';
import { Button, Empty, KV, NumberInput, Section, Sheet, TextArea, TextInput, toast } from '../../ui/primitives';
import { BalanceLine } from '../../ui/charts';
import { Icon } from '../../ui/icons';
import { CALCULATOR } from '../../ui/labels';

type Vals = Record<string, string>;

const DESCRIPTIONS: Record<CalculatorKind, string> = {
  profit: 'Κέρδος, περιθώριο επί της τιμής και επιβάρυνση επί του κόστους. Τιμή για στόχο περιθωρίου.',
  breakeven: 'Πόσες μονάδες ή πόσα έσοδα χρειάζονται για να καλυφθούν τα σταθερά κόστη.',
  roi: 'Απόδοση επένδυσης, ετησιοποιημένη απόδοση και χρόνος απόσβεσης.',
  cashflow: 'Προβολή ταμειακού υπολοίπου μήνα-μήνα με ρυθμούς μεταβολής.',
  pricing: 'Τιμή με ΦΠΑ, περιθώριο και επίδραση αλλαγών τιμής στο κέρδος.',
  scenarios: 'Αισιόδοξο, βασικό και απαισιόδοξο σενάριο με σταθμισμένο αναμενόμενο κέρδος.',
};

const DEFAULTS: Record<CalculatorKind, Vals> = {
  profit: { revenue: '', costs: '', unitCost: '', targetMargin: '30' },
  breakeven: { fixedCosts: '', unitPrice: '', unitVariableCost: '', expectedUnits: '' },
  roi: { investment: '', totalReturn: '', months: '12' },
  cashflow: { openingBalance: '', monthlyInflow: '', monthlyOutflow: '', inflowGrowth: '0', outflowGrowth: '0', months: '12', oneOffAmount: '', oneOffMonth: '' },
  pricing: { unitCost: '', netPrice: '', vatRate: '24', volume: '', fixedCosts: '0', elasticity: '0' },
  scenarios: {
    aRevenue: '', aVar: '', aFixed: '', aProb: '25',
    bRevenue: '', bVar: '', bFixed: '', bProb: '50',
    cRevenue: '', cVar: '', cFixed: '', cProb: '25',
  },
};

const KINDS = Object.keys(DEFAULTS) as CalculatorKind[];
const n = (s: string | undefined, fallback = 0) => parseNumber(s ?? '') ?? fallback;
const pct = (s: string | undefined, fallback = 0) => n(s, fallback) / 100;

export function Calculators({ kind }: { kind?: string }) {
  const saved = useCollection('calculations');
  if (!kind || !KINDS.includes(kind as CalculatorKind)) {
    return (
      <>
        <div className="tool-grid">
          {KINDS.map((k) => (
            <a key={k} className="tool-card" href={`#/finance/tools/${k}`}>
              <span className="tool-title">{CALCULATOR[k]}</span>
              <span className="tool-text">{DESCRIPTIONS[k]}</span>
              <span className="tool-meta">{saved.filter((s) => s.kind === k).length ? `${saved.filter((s) => s.kind === k).length} αποθηκευμένα` : ' '}</span>
            </a>
          ))}
        </div>
      </>
    );
  }
  return <CalculatorShell key={kind} kind={kind as CalculatorKind} />;
}

function CalculatorShell({ kind }: { kind: CalculatorKind }) {
  const all = useCollection('calculations');
  const saved = all.filter((c) => c.kind === kind).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const [vals, setVals] = useState<Vals>(DEFAULTS[kind]);
  const [current, setCurrent] = useState<SavedCalculation | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (k: string, v: string) => setVals((s) => ({ ...s, [k]: v }));

  const load = (c: SavedCalculation) => {
    const next: Vals = { ...DEFAULTS[kind] };
    for (const [k, v] of Object.entries(c.inputs)) next[k] = numStr(v);
    setVals(next);
    setCurrent(c);
    toast(`Φορτώθηκε: ${c.name}`);
  };

  const Calc = CALCS[kind];
  return (
    <>
      <div className="toolbar">
        <Button variant="plain" size="sm" icon="chevronLeft" onClick={() => navigate('/finance/tools')}>Εργαλεία</Button>
        <span className="spacer" />
        <Button variant="plain" size="sm" onClick={() => { setVals(DEFAULTS[kind]); setCurrent(null); }}>Καθαρισμός</Button>
        <Button variant="primary" size="sm" onClick={() => setSaving(true)}>{current ? 'Αποθήκευση' : 'Αποθήκευση ως…'}</Button>
      </div>
      <h2 className="calc-title">{CALCULATOR[kind]}{current && <span className="muted"> · {current.name}</span>}</h2>
      <p className="muted calc-desc">{DESCRIPTIONS[kind]}</p>
      <Calc v={vals} set={set} setAll={setVals} />
      <Section title="Αποθηκευμένοι υπολογισμοί">
        {saved.length === 0 ? <Empty title="Κανένας ακόμη" text="Αποθηκεύστε υπολογισμούς για να τους ξαναβρείτε ή να τους συγκρίνετε αργότερα." /> : (
          <ul className="list">
            {saved.map((c) => (
              <li key={c.id} className={`row ${current?.id === c.id ? 'is-current' : ''}`}>
                <button className="row-main" onClick={() => load(c)}>
                  <span className="row-text"><span className="row-title">{c.name}</span>{c.notes && <span className="row-sub">{c.notes}</span>}</span>
                </button>
                <Button size="sm" variant="plain" icon="trash" aria-label={`Διαγραφή ${c.name}`} onClick={async () => { if (await deleteRecord('calculations', c.id, c.name) && current?.id === c.id) setCurrent(null); }} />
              </li>
            ))}
          </ul>
        )}
      </Section>
      {saving && <SaveSheet kind={kind} vals={vals} current={current} onClose={() => setSaving(false)} onSaved={setCurrent} />}
    </>
  );
}

function SaveSheet({ kind, vals, current, onClose, onSaved }: { kind: CalculatorKind; vals: Vals; current: SavedCalculation | null; onClose: () => void; onSaved: (c: SavedCalculation) => void }) {
  const [name, setName] = useState(current?.name ?? '');
  const [notes, setNotes] = useState(current?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const inputs: Record<string, number> = {};
  for (const [k, v] of Object.entries(vals)) {
    const x = parseNumber(v);
    if (x !== null) inputs[k] = x;
  }
  const save = async (asNew: boolean) => {
    const rec = await saveRecord('calculations', asNew ? null : current?.id ?? null, { name, kind, inputs, notes }, setErrors);
    if (rec) {
      onSaved(rec);
      onClose();
    }
  };
  return (
    <Sheet open onClose={onClose} title="Αποθήκευση υπολογισμού" footer={
      <>
        <Button onClick={onClose}>Άκυρο</Button>
        {current && <Button onClick={() => save(true)}>Ως νέο</Button>}
        <Button variant="primary" onClick={() => save(false)}>{current ? 'Ενημέρωση' : 'Αποθήκευση'}</Button>
      </>
    }>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(false); }}>
        <TextInput label="Όνομα" required value={name} onChange={setName} error={errors.name} placeholder="π.χ. Νέο κατάστημα — βασικό σενάριο" />
        <TextArea label="Σημειώσεις" value={notes} onChange={setNotes} />
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- */

type CalcProps = { v: Vals; set: (k: string, v: string) => void; setAll: (v: Vals) => void };

function Layout({ inputs, results, formula }: { inputs: ReactNode; results: ReactNode; formula: ReactNode }) {
  return (
    <div className="calc">
      <Section title="Δεδομένα" className="calc-inputs"><div className="form">{inputs}</div></Section>
      <div className="calc-results">
        <Section title="Αποτελέσματα">{results}</Section>
        <details className="disclosure formula">
          <summary>Πώς υπολογίζεται</summary>
          <div className="formula-body">{formula}</div>
        </details>
      </div>
    </div>
  );
}

function useCur() {
  return useSettings().baseCurrency;
}

function ProfitCalc({ v, set }: CalcProps) {
  const cur = useCur();
  const r = profitAndMargin(n(v.revenue), n(v.costs));
  const uc = n(v.unitCost);
  const tm = pct(v.targetMargin);
  const pm = priceForMargin(uc, tm);
  const pk = priceForMarkup(uc, tm);
  return (
    <Layout
      inputs={<>
        <div className="form-row"><NumberInput label="Έσοδα" value={v.revenue} onChange={(x) => set('revenue', x)} /><NumberInput label="Κόστος" value={v.costs} onChange={(x) => set('costs', x)} /></div>
        <p className="form-sub">Τιμή για στόχο</p>
        <div className="form-row"><NumberInput label="Κόστος μονάδας" value={v.unitCost} onChange={(x) => set('unitCost', x)} /><NumberInput label="Στόχος" suffix="%" value={v.targetMargin} onChange={(x) => set('targetMargin', x)} /></div>
      </>}
      results={<div className="kv-list">
        <KV k="Κέρδος" v={formatMoney(r.profit, cur)} strong tone={r.profit < 0 ? 'neg' : null} />
        <KV k="Περιθώριο (επί τιμής)" v={formatPercent(r.marginPct)} />
        <KV k="Επιβάρυνση (επί κόστους)" v={formatPercent(r.markupPct)} />
        <KV k={`Τιμή για περιθώριο ${formatNumber(tm * 100, 1)} %`} v={formatMoney(pm, cur)} strong />
        <KV k={`Τιμή για επιβάρυνση ${formatNumber(tm * 100, 1)} %`} v={formatMoney(pk, cur)} />
      </div>}
      formula={<ul>
        <li>Κέρδος = Έσοδα − Κόστος</li>
        <li>Περιθώριο = Κέρδος ÷ Έσοδα</li>
        <li>Επιβάρυνση (markup) = Κέρδος ÷ Κόστος</li>
        <li>Τιμή για περιθώριο m = Κόστος ÷ (1 − m) — π.χ. κόστος 60, m = 40 % → 100</li>
        <li>Τιμή για επιβάρυνση k = Κόστος × (1 + k) — π.χ. κόστος 60, k = 40 % → 84</li>
      </ul>}
    />
  );
}

function BreakEvenCalc({ v, set }: CalcProps) {
  const cur = useCur();
  const r = breakEven({ fixedCosts: n(v.fixedCosts), unitPrice: n(v.unitPrice), unitVariableCost: n(v.unitVariableCost), expectedUnits: parseNumber(v.expectedUnits) ?? undefined });
  const filled = v.unitPrice !== '';
  return (
    <Layout
      inputs={<>
        <NumberInput label="Σταθερά κόστη περιόδου" value={v.fixedCosts} onChange={(x) => set('fixedCosts', x)} hint="Ενοίκιο, μισθοί, συνδρομές — ό,τι δεν αλλάζει με τις πωλήσεις" />
        <div className="form-row"><NumberInput label="Τιμή πώλησης / μον." value={v.unitPrice} onChange={(x) => set('unitPrice', x)} /><NumberInput label="Μεταβλητό κόστος / μον." value={v.unitVariableCost} onChange={(x) => set('unitVariableCost', x)} /></div>
        <NumberInput label="Αναμενόμενες πωλήσεις (μον.)" value={v.expectedUnits} onChange={(x) => set('expectedUnits', x)} placeholder="προαιρετικό" />
      </>}
      results={!filled ? <p className="muted">Συμπληρώστε τιμή και κόστος μονάδας.</p> : r.breakEvenUnits === null ? (
        <p className="tone-neg">Το νεκρό σημείο δεν επιτυγχάνεται: η τιμή δεν καλύπτει το μεταβλητό κόστος (συνεισφορά {formatMoney(r.contributionPerUnit, cur)}).</p>
      ) : (
        <div className="kv-list">
          <KV k="Συνεισφορά ανά μονάδα" v={formatMoney(r.contributionPerUnit, cur)} />
          <KV k="Περιθώριο συνεισφοράς" v={formatPercent(r.contributionMarginPct)} />
          <KV k="Νεκρό σημείο (μονάδες)" v={`${formatNumber(r.breakEvenUnitsRounded, 0)} μον.`} strong />
          <KV k="Νεκρό σημείο (έσοδα)" v={formatMoney(r.breakEvenRevenue, cur)} strong />
          {r.safetyMarginPct !== null && <KV k="Περιθώριο ασφαλείας" v={formatPercent(r.safetyMarginPct)} tone={r.safetyMarginPct < 0 ? 'neg' : 'pos'} />}
        </div>
      )}
      formula={<ul>
        <li>Συνεισφορά = Τιμή − Μεταβλητό κόστος</li>
        <li>Νεκρό σημείο (μον.) = Σταθερά ÷ Συνεισφορά, στρογγυλεμένο προς τα πάνω</li>
        <li>Νεκρό σημείο (έσοδα) = Μονάδες × Τιμή</li>
        <li>Περιθώριο ασφαλείας = (Αναμενόμενες − Νεκρό σημείο) ÷ Αναμενόμενες</li>
      </ul>}
    />
  );
}

function RoiCalc({ v, set }: CalcProps) {
  const cur = useCur();
  const r = roi({ investment: n(v.investment), totalReturn: n(v.totalReturn), months: n(v.months, 12) });
  return (
    <Layout
      inputs={<>
        <NumberInput label="Επένδυση" value={v.investment} onChange={(x) => set('investment', x)} />
        <NumberInput label="Συνολική επιστροφή" value={v.totalReturn} onChange={(x) => set('totalReturn', x)} hint="Όλα τα χρήματα που επιστρέφουν στην περίοδο, μαζί με το κεφάλαιο" />
        <NumberInput label="Διάρκεια" suffix="μήνες" value={v.months} onChange={(x) => set('months', x)} />
      </>}
      results={<div className="kv-list">
        <KV k="Καθαρό όφελος" v={formatMoney(r.netGain, cur)} tone={r.netGain < 0 ? 'neg' : null} />
        <KV k="ROI περιόδου" v={formatPercent(r.roiPct)} strong tone={r.roiPct !== null && r.roiPct < 0 ? 'neg' : null} />
        <KV k="Ετησιοποιημένη απόδοση" v={formatPercent(r.annualizedRoiPct)} />
        <KV k="Απόσβεση" v={r.paybackMonths === null ? '—' : `${formatNumber(r.paybackMonths, 1)} μήνες`} strong />
      </div>}
      formula={<ul>
        <li>Καθαρό όφελος = Επιστροφή − Επένδυση</li>
        <li>ROI = Καθαρό όφελος ÷ Επένδυση</li>
        <li>Ετησιοποιημένη = (1 + ROI)^(12 ÷ μήνες) − 1 (με ανατοκισμό)</li>
        <li>Απόσβεση = Επένδυση ÷ (Επιστροφή ÷ μήνες), υποθέτοντας ομοιόμορφες μηνιαίες επιστροφές</li>
      </ul>}
    />
  );
}

function CashFlowCalc({ v, set, setAll }: CalcProps) {
  const cur = useCur();
  const settings = useSettings();
  const txs = useCollection('transactions');
  const r = projectCashFlow({
    openingBalance: n(v.openingBalance), monthlyInflow: n(v.monthlyInflow), monthlyOutflow: n(v.monthlyOutflow),
    inflowGrowthPct: pct(v.inflowGrowth), outflowGrowthPct: pct(v.outflowGrowth), months: n(v.months, 12),
    oneOffAmount: parseNumber(v.oneOffAmount) ?? undefined, oneOffMonth: parseNumber(v.oneOffMonth) ?? undefined,
  });
  const fromLedger = () => {
    const a = trailingAverages(txs, { baseCurrency: settings.baseCurrency, rates: settings.fxRates }, todayIso().slice(0, 7), 3);
    setAll({ ...v, monthlyInflow: numStr(Math.round(a.avgIncome * 100) / 100), monthlyOutflow: numStr(Math.round(a.avgExpense * 100) / 100) });
    toast('Μέσοι όροι των 3 τελευταίων ολοκληρωμένων μηνών');
  };
  const labels = r.rows.map((x) => `Μ${x.month}`);
  return (
    <Layout
      inputs={<>
        <NumberInput label="Αρχικό ταμειακό υπόλοιπο" value={v.openingBalance} onChange={(x) => set('openingBalance', x)} />
        <div className="form-row"><NumberInput label="Μηνιαίες εισροές" value={v.monthlyInflow} onChange={(x) => set('monthlyInflow', x)} /><NumberInput label="Μηνιαίες εκροές" value={v.monthlyOutflow} onChange={(x) => set('monthlyOutflow', x)} /></div>
        {txs.length > 0 && <Button size="sm" variant="plain" icon="copy" onClick={fromLedger}>Συμπλήρωση από τις κινήσεις μου</Button>}
        <div className="form-row"><NumberInput label="Μεταβολή εισροών / μήνα" suffix="%" value={v.inflowGrowth} onChange={(x) => set('inflowGrowth', x)} /><NumberInput label="Μεταβολή εκροών / μήνα" suffix="%" value={v.outflowGrowth} onChange={(x) => set('outflowGrowth', x)} /></div>
        <NumberInput label="Ορίζοντας" suffix="μήνες" value={v.months} onChange={(x) => set('months', x)} hint="1–60" />
        <div className="form-row"><NumberInput label="Έκτακτο ποσό" value={v.oneOffAmount} onChange={(x) => set('oneOffAmount', x)} placeholder="π.χ. −5000" hint="Αρνητικό = πληρωμή" /><NumberInput label="Στον μήνα" value={v.oneOffMonth} onChange={(x) => set('oneOffMonth', x)} placeholder="π.χ. 3" /></div>
      </>}
      results={<>
        <div className="kv-list">
          <KV k="Τελικό υπόλοιπο" v={formatMoney(r.closingBalance, cur)} strong tone={r.closingBalance < 0 ? 'neg' : null} />
          <KV k="Χαμηλότερο υπόλοιπο" v={formatMoney(r.lowestBalance, cur)} tone={r.lowestBalance < 0 ? 'neg' : null} />
          <KV k="Σύνολο εισροών" v={formatMoney(r.totalInflow, cur)} />
          <KV k="Σύνολο εκροών" v={formatMoney(r.totalOutflow, cur)} />
        </div>
        {r.firstNegativeMonth !== null && <p className="callout callout-neg"><Icon name="alert" size={16} /> Το ταμείο γίνεται αρνητικό στον μήνα {r.firstNegativeMonth}.</p>}
        <BalanceLine values={r.rows.map((x) => x.closingBalance)} labels={labels} currency={cur} title="Υπόλοιπο τέλους μήνα" />
        <details className="disclosure">
          <summary>Πίνακας ανά μήνα</summary>
          <div className="table-scroll">
            <table className="table">
              <thead><tr><th>Μήνας</th><th className="num">Εισροές</th><th className="num">Εκροές</th><th className="num">Καθαρό</th><th className="num">Υπόλοιπο</th></tr></thead>
              <tbody>{r.rows.map((x) => <tr key={x.month}><td>{x.month}</td><td className="num">{formatMoney(x.inflow, cur)}</td><td className="num">{formatMoney(x.outflow, cur)}</td><td className="num">{formatMoney(x.net, cur)}</td><td className={`num ${x.closingBalance < 0 ? 'tone-neg' : ''}`}>{formatMoney(x.closingBalance, cur)}</td></tr>)}</tbody>
            </table>
          </div>
        </details>
      </>}
      formula={<ul>
        <li>Εισροές μήνα m = Μηνιαίες εισροές × (1 + μεταβολή)^(m − 1)</li>
        <li>Εκροές μήνα m = Μηνιαίες εκροές × (1 + μεταβολή)^(m − 1)</li>
        <li>Υπόλοιπο m = Υπόλοιπο m−1 + Εισροές − Εκροές (+ έκτακτο ποσό στον μήνα του)</li>
        <li>Η «συμπλήρωση από κινήσεις» χρησιμοποιεί τον μέσο όρο των 3 τελευταίων <em>ολοκληρωμένων</em> μηνών· ο τρέχων μήνας εξαιρείται.</li>
      </ul>}
    />
  );
}

function PricingCalc({ v, set }: CalcProps) {
  const cur = useCur();
  const r = simulatePricing({ unitCost: n(v.unitCost), netPrice: n(v.netPrice), vatRatePct: pct(v.vatRate), volume: n(v.volume), fixedCosts: n(v.fixedCosts), elasticity: n(v.elasticity) });
  return (
    <Layout
      inputs={<>
        <div className="form-row"><NumberInput label="Κόστος μονάδας" value={v.unitCost} onChange={(x) => set('unitCost', x)} hint="Χωρίς ΦΠΑ" /><NumberInput label="Τιμή πώλησης" value={v.netPrice} onChange={(x) => set('netPrice', x)} hint="Χωρίς ΦΠΑ" /></div>
        <div className="form-row"><NumberInput label="ΦΠΑ" suffix="%" value={v.vatRate} onChange={(x) => set('vatRate', x)} hint="Ελλάδα: κανονικός 24 % — ελέγξτε τον συντελεστή του προϊόντος σας" /><NumberInput label="Όγκος πωλήσεων" suffix="μον." value={v.volume} onChange={(x) => set('volume', x)} /></div>
        <div className="form-row"><NumberInput label="Σταθερά κόστη περιόδου" value={v.fixedCosts} onChange={(x) => set('fixedCosts', x)} /><NumberInput label="Ελαστικότητα ζήτησης" value={v.elasticity} onChange={(x) => set('elasticity', x)} hint="Δική σας υπόθεση. −1,5: +10 % τιμή → −15 % όγκος. 0: ο όγκος δεν αλλάζει." /></div>
      </>}
      results={<>
        <div className="kv-list">
          <KV k="Τιμή με ΦΠΑ" v={formatMoney(r.grossPrice, cur)} strong />
          <KV k="ΦΠΑ ανά μονάδα" v={formatMoney(r.vatPerUnit, cur)} />
          <KV k="Συνεισφορά ανά μονάδα" v={formatMoney(r.unitContribution, cur)} tone={r.unitContribution < 0 ? 'neg' : null} />
          <KV k="Περιθώριο" v={formatPercent(r.marginPct)} />
          <KV k="Επιβάρυνση" v={formatPercent(r.markupPct)} />
          <KV k="Κέρδος περιόδου" v={formatMoney(r.profit, cur)} strong tone={r.profit < 0 ? 'neg' : null} />
        </div>
        <div className="table-scroll">
          <table className="table">
            <thead><tr><th>Μεταβολή τιμής</th><th className="num">Τιμή</th><th className="num">Με ΦΠΑ</th><th className="num">Όγκος</th><th className="num">Κέρδος</th></tr></thead>
            <tbody>
              {r.points.map((p) => (
                <tr key={p.priceChangePct} className={p.priceChangePct === 0 ? 'is-base' : ''}>
                  <td>{p.priceChangePct === 0 ? 'Τρέχουσα' : formatPercent(p.priceChangePct, 0)}</td>
                  <td className="num">{formatMoney(p.netPrice, cur)}</td>
                  <td className="num">{formatMoney(p.grossPrice, cur)}</td>
                  <td className="num">{formatNumber(p.volume, 0)}</td>
                  <td className={`num ${p.profit < 0 ? 'tone-neg' : ''}`}>{formatMoney(p.profit, cur)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>}
      formula={<ul>
        <li>Τιμή με ΦΠΑ = Τιμή × (1 + ΦΠΑ)</li>
        <li>Περιθώριο = (Τιμή − Κόστος) ÷ Τιμή · Επιβάρυνση = (Τιμή − Κόστος) ÷ Κόστος</li>
        <li>Κέρδος = (Τιμή − Κόστος) × Όγκος − Σταθερά</li>
        <li>Νέος όγκος = Όγκος × max(0, 1 + Ελαστικότητα × Μεταβολή τιμής). Γραμμικό μοντέλο με δική σας υπόθεση — όχι πρόβλεψη αγοράς.</li>
      </ul>}
    />
  );
}

function ScenarioCalc({ v, set }: CalcProps) {
  const cur = useCur();
  const defs = [['a', 'Αισιόδοξο'], ['b', 'Βασικό'], ['c', 'Απαισιόδοξο']] as const;
  const r = useMemo(() => analyseScenarios(defs.map(([k, label]) => ({ label, revenue: n(v[`${k}Revenue`]), variableCostPct: pct(v[`${k}Var`]), fixedCosts: n(v[`${k}Fixed`]), probability: pct(v[`${k}Prob`]) }))), [v]);
  return (
    <Layout
      inputs={<>
        {defs.map(([k, label]) => (
          <fieldset key={k} className="fieldset">
            <legend>{label}</legend>
            <div className="form-row"><NumberInput label="Έσοδα" value={v[`${k}Revenue`]} onChange={(x) => set(`${k}Revenue`, x)} /><NumberInput label="Μεταβλητό κόστος" suffix="% εσόδων" value={v[`${k}Var`]} onChange={(x) => set(`${k}Var`, x)} /></div>
            <div className="form-row"><NumberInput label="Σταθερά κόστη" value={v[`${k}Fixed`]} onChange={(x) => set(`${k}Fixed`, x)} /><NumberInput label="Πιθανότητα" suffix="%" value={v[`${k}Prob`]} onChange={(x) => set(`${k}Prob`, x)} /></div>
          </fieldset>
        ))}
      </>}
      results={<>
        <div className="table-scroll">
          <table className="table">
            <thead><tr><th>Σενάριο</th><th className="num">Έσοδα</th><th className="num">Κέρδος</th><th className="num">Περιθώριο</th><th className="num">Βάρος</th></tr></thead>
            <tbody>{r.outcomes.map((o) => <tr key={o.label}><td>{o.label}</td><td className="num">{formatMoney(o.revenue, cur)}</td><td className={`num ${o.profit < 0 ? 'tone-neg' : ''}`}>{formatMoney(o.profit, cur)}</td><td className="num">{formatPercent(o.marginPct)}</td><td className="num">{formatPercent(o.weight, 0)}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="kv-list">
          <KV k="Αναμενόμενο κέρδος" v={formatMoney(r.expectedProfit, cur)} strong tone={r.expectedProfit !== null && r.expectedProfit < 0 ? 'neg' : null} />
          <KV k="Εύρος (καλύτερο − χειρότερο)" v={formatMoney(r.spread, cur)} />
        </div>
        {Math.abs(r.probabilitySum - 1) > 0.001 && r.probabilitySum > 0 && <p className="footnote">Οι πιθανότητες αθροίζουν {formatPercent(r.probabilitySum, 0)} και κανονικοποιήθηκαν σε 100 %.</p>}
      </>}
      formula={<ul>
        <li>Κέρδος σεναρίου = Έσοδα − Έσοδα × Μεταβλητό % − Σταθερά</li>
        <li>Βάρος = Πιθανότητα ÷ Άθροισμα πιθανοτήτων</li>
        <li>Αναμενόμενο κέρδος = Σ (Βάρος × Κέρδος)</li>
      </ul>}
    />
  );
}

const CALCS: Record<CalculatorKind, (p: CalcProps) => ReactNode> = {
  profit: ProfitCalc,
  breakeven: BreakEvenCalc,
  roi: RoiCalc,
  cashflow: CashFlowCalc,
  pricing: PricingCalc,
  scenarios: ScenarioCalc,
};
