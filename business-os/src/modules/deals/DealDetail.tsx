import { useState } from 'react';
import { navigate, useCollection } from '../../app/hooks';
import { formatMoney, formatNumber, formatPercent } from '../../core/money';
import { store } from '../../core/store';
import { formatDate, todayIso } from '../../core/util';
import { dealMetrics, dealWarnings } from '../../finance/deal';
import { Badge, Button, Empty, KV, PageHeader, Section, Stat, confirmAction, toast, toastError } from '../../ui/primitives';
import { Icon } from '../../ui/icons';
import { DEAL_STATUS } from '../../ui/labels';
import { DealForm } from './DealForm';
import { DecideSheet, DecisionForm, DecisionReviewSheet } from '../execution/forms';
import { DecisionList } from '../execution/ExecutionPage';
import type { Decision } from '../../core/types';

export function DealDetail({ id }: { id: string }) {
  const d = useCollection('deals').find((x) => x.id === id);
  const linkedTx = useCollection('transactions').filter((t) => t.dealId === id);
  const [editing, setEditing] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const decisions = useCollection('decisions').filter((x) => x.dealId === id);
  const [decision, setDecision] = useState<Decision | 'new' | null>(null);
  const [deciding, setDeciding] = useState<Decision | null>(null);
  const [reviewing, setReviewing] = useState<Decision | null>(null);
  if (!d) return <div className="page"><PageHeader title="Δεν βρέθηκε" back={{ href: '#/deals', label: 'Συμφωνίες' }} /><Empty title="Η συμφωνία δεν υπάρχει ή διαγράφηκε." /></div>;

  const m = dealMetrics(d);
  const warnings = dealWarnings(d, m);
  const supplier = store.get('contacts', d.supplierId);
  const buyer = store.get('contacts', d.buyerId);
  const c = d.currency;

  const recordInLedger = async () => {
    const ok = await confirmAction({
      title: 'Καταχώριση στα οικονομικά',
      text: `Θα δημιουργηθούν δύο κινήσεις με σημερινή ημερομηνία: έσοδο ${formatMoney(m.revenue, c)} και έξοδο ${formatMoney(m.totalCosts, c)}, συνδεδεμένες με αυτή τη συμφωνία. Μπορείτε να τις διορθώσετε μετά.`,
      confirm: 'Καταχώριση',
      danger: false,
    });
    if (!ok) return;
    try {
      const base = { date: todayIso(), currency: c, contactId: null, dealId: d.id, projectId: null };
      await store.create('transactions', { ...base, kind: 'income', amount: Math.round(m.revenue * 100) / 100, category: 'Πωλήσεις', description: d.title, contactId: d.buyerId });
      await store.create('transactions', { ...base, kind: 'expense', amount: Math.round(m.totalCosts * 100) / 100, category: 'Κόστος συμφωνιών', description: d.title, contactId: d.supplierId });
      toast('Καταχωρήθηκαν 2 κινήσεις');
    } catch (e) {
      toastError(e);
    }
  };

  return (
    <div className="page">
      <PageHeader
        back={{ href: '#/deals', label: 'Συμφωνίες' }}
        title={d.title}
        subtitle={<><Badge tone={d.status === 'completed' ? 'pos' : d.status === 'cancelled' ? 'neg' : 'neutral'}>{DEAL_STATUS[d.status]}</Badge>{d.product && <span> {d.product}</span>}{d.tags.map((t) => <Badge key={t}>{t}</Badge>)}</>}
        actions={<>
          <Button icon="copy" aria-label="Αντίγραφο" onClick={() => setDuplicating(true)} />
          <Button icon="edit" onClick={() => setEditing(true)}>Επεξεργασία</Button>
        </>}
      />

      <div className="kpis kpis-4">
        <Stat label="Καθαρό κέρδος" value={formatMoney(m.netProfit, c)} tone={m.netProfit < 0 ? 'neg' : 'pos'} />
        <Stat label="Περιθώριο" value={formatPercent(m.marginPct)} />
        <Stat label="Απόδοση κεφαλαίου" value={formatPercent(m.roiPct)} />
        <Stat label="Νεκρό σημείο / μον." value={formatMoney(m.breakEvenSellingPrice, c)} sub={`Τιμή πώλησης ${formatMoney(d.sellingPrice, c)}`} />
      </div>

      {warnings.length > 0 && (
        <div className="callout callout-warn">
          <Icon name="alert" size={18} />
          <ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}

      <div className="grid-2">
        <Section title="Ανάλυση κερδοφορίας">
          <div className="kv-list">
            <KV k={`Έσοδα (${formatNumber(d.quantity)} ${d.unit} × ${formatMoney(d.sellingPrice, c)})`} v={formatMoney(m.revenue, c)} strong />
            <KV k={`Αγορά (${formatNumber(d.quantity)} × ${formatMoney(d.purchasePrice, c)})`} v={`−${formatMoney(m.purchaseCost, c)}`} indent />
            <KV k="Μεταφορικά" v={`−${formatMoney(m.transportCost, c)}`} indent />
            {d.expenses.map((e, i) => <KV key={i} k={e.label} v={`−${formatMoney(e.amount, c)}`} indent />)}
            <KV k={d.commissionType === 'percent' ? `Προμήθεια (${formatNumber(d.commissionValue)} % επί πώλησης)` : 'Προμήθεια (σταθερή)'} v={`−${formatMoney(m.commission, c)}`} indent />
            <KV k="Συνολικό κόστος" v={formatMoney(m.totalCosts, c)} />
            <KV k="Καθαρό κέρδος" v={formatMoney(m.netProfit, c)} strong tone={m.netProfit < 0 ? 'neg' : 'pos'} />
            <KV k="Κέρδος ανά μονάδα" v={formatMoney(m.profitPerUnit, c)} />
            <KV k="Δεσμευμένο κεφάλαιο" v={formatMoney(m.capitalOutlay, c)} />
          </div>
          <details className="disclosure formula">
            <summary>Πώς υπολογίζεται</summary>
            <ul className="formula-body">
              <li>Κόστος = Αγορά + Μεταφορικά + Πρόσθετα έξοδα + Προμήθεια</li>
              <li>Περιθώριο = Καθαρό κέρδος ÷ Έσοδα</li>
              <li>Απόδοση κεφαλαίου = Καθαρό κέρδος ÷ (Αγορά + Μεταφορικά + Πρόσθετα έξοδα)</li>
              <li>Νεκρό σημείο: η τιμή πώλησης ανά μονάδα όπου το κέρδος μηδενίζεται (με ποσοστιαία προμήθεια: Κεφάλαιο ÷ (Ποσότητα × (1 − προμήθεια %)))</li>
            </ul>
          </details>
        </Section>

        <div className="stack">
          <Section title="Μέρη & χρόνος">
            <div className="kv-list">
              <KV k="Προμηθευτής" v={supplier ? <a href={`#/contacts/${supplier.id}`}>{supplier.name}</a> : '—'} />
              <KV k="Αγοραστής" v={buyer ? <a href={`#/contacts/${buyer.id}`}>{buyer.name}</a> : '—'} />
              <KV k="Εκτ. κλείσιμο" v={formatDate(d.expectedCloseDate)} />
              <KV k="Επίπεδο κινδύνου" v={<span className="pips" aria-label={`${d.riskLevel} από 5`}>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= d.riskLevel ? 'on risk' : ''} />)}</span>} />
            </div>
          </Section>
          <Section title="Οικονομικά" action={<Button size="sm" variant="plain" icon="plus" onClick={recordInLedger}>Καταχώριση</Button>}>
            {linkedTx.length === 0 ? <p className="muted pad">Δεν υπάρχουν συνδεδεμένες κινήσεις.</p> : (
              <ul className="list compact">
                {linkedTx.map((t) => (
                  <li key={t.id} className="row"><div className="row-main static"><span className="row-text"><span className="row-title">{t.category || t.description}</span><span className="row-sub">{formatDate(t.date)}</span></span><span className={`amount ${t.kind === 'income' ? 'tone-pos' : ''}`}>{t.kind === 'income' ? '+' : '−'}{formatMoney(t.amount, t.currency)}</span></div></li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>

      <div className="grid-2">
        <Section title="Κίνδυνοι">{d.risks ? <p className="pre pad">{d.risks}</p> : <p className="muted pad">Δεν έχουν καταγραφεί.</p>}</Section>
        <Section title="Σημειώσεις διαπραγμάτευσης">{d.negotiationNotes ? <p className="pre pad">{d.negotiationNotes}</p> : <p className="muted pad">Δεν υπάρχουν σημειώσεις.</p>}</Section>
      </div>
      <div className="grid-2">
        <Section title="Αποφάσεις" action={<Button size="sm" variant="plain" icon="plus" onClick={() => setDecision('new')}>Απόφαση</Button>}>
          {decisions.length === 0 ? <p className="muted pad">Καμία απόφαση συνδεδεμένη με τη συμφωνία.</p> : <DecisionList items={decisions} onOpen={setDecision} onDecide={setDeciding} onReview={setReviewing} />}
        </Section>
      </div>

      {editing && <DealForm editing={d} onClose={() => setEditing(false)} />}
      {decision && <DecisionForm editing={decision === 'new' ? null : decision} preset={{ dealId: id }} onClose={() => setDecision(null)} />}
      {deciding && <DecideSheet item={deciding} onClose={() => setDeciding(null)} />}
      {reviewing && <DecisionReviewSheet item={reviewing} onClose={() => setReviewing(null)} />}
      {duplicating && <DealForm editing={null} duplicateOf={d} onClose={() => setDuplicating(false)} onSaved={(nd) => navigate(`/deals/${nd.id}`)} />}
    </div>
  );
}

