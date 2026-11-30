import { useState } from 'react';
import { useCollection, useForm } from '../../app/hooks';
import { deleteRecord, exportCsv, saveRecord } from '../../app/actions';
import { store } from '../../core/store';
import { addDays, formatDate, relativeDay, todayIso } from '../../core/util';
import { formatMoney } from '../../core/money';
import { dealMetrics } from '../../finance/deal';
import type { FollowUp, Interaction, InteractionChannel } from '../../core/types';
import { Badge, Button, DateInput, Empty, KV, PageHeader, Section, Select, Sheet, TextArea, TextInput, toastError } from '../../ui/primitives';
import { Icon } from '../../ui/icons';
import { CHANNEL, CONTACT_KIND, DEAL_STATUS } from '../../ui/labels';
import { ContactForm } from './ContactsPage';

export function ContactDetail({ id }: { id: string }) {
  const c = useCollection('contacts').find((x) => x.id === id);
  const interactions = useCollection('interactions').filter((i) => i.contactId === id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const followups = useCollection('followups').filter((f) => f.contactId === id);
  const deals = useCollection('deals').filter((d) => d.supplierId === id || d.buyerId === id);
  const txs = useCollection('transactions').filter((t) => t.contactId === id);
  const [editing, setEditing] = useState(false);
  const [interaction, setInteraction] = useState<Interaction | 'new' | null>(null);
  const [followup, setFollowup] = useState<FollowUp | 'new' | null>(null);
  const today = todayIso();

  if (!c) return <div className="page"><PageHeader title="Δεν βρέθηκε" back={{ href: '#/contacts', label: 'Σχέσεις' }} /><Empty title="Η επαφή δεν υπάρχει ή διαγράφηκε." /></div>;

  const openF = followups.filter((f) => !f.done).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const doneF = followups.filter((f) => f.done).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''));
  const web = c.website && (/^https?:\/\//i.test(c.website) ? c.website : `https://${c.website}`);

  return (
    <div className="page">
      <PageHeader
        back={{ href: '#/contacts', label: 'Σχέσεις' }}
        title={c.name}
        subtitle={<>{[c.role, c.company].filter(Boolean).join(', ')} <Badge>{CONTACT_KIND[c.kind]}</Badge>{c.tags.map((t) => <Badge key={t}>{t}</Badge>)}</>}
        actions={<Button icon="edit" onClick={() => setEditing(true)}>Επεξεργασία</Button>}
      />
      <div className="action-tiles">
        {c.phone ? <a className="tile" href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}><Icon name="phone" /><span>Κλήση</span></a> : null}
        {c.email ? <a className="tile" href={`mailto:${c.email}`}><Icon name="mail" /><span>Email</span></a> : null}
        <button className="tile" onClick={() => setInteraction('new')}><Icon name="plus" /><span>Επικοινωνία</span></button>
        <button className="tile" onClick={() => setFollowup('new')}><Icon name="calendar" /><span>Υπενθύμιση</span></button>
      </div>

      <div className="grid-2">
        <div className="stack">
          <Section title="Υπενθυμίσεις">
            {openF.length === 0 ? <p className="muted pad">Καμία ανοιχτή υπενθύμιση.</p> : (
              <ul className="list">
                {openF.map((f) => (
                  <li key={f.id} className="row">
                    <button className="check" aria-label="Ολοκληρώθηκε" onClick={() => store.update('followups', f.id, { done: true, doneAt: new Date().toISOString() }).catch(toastError)}><Icon name="circle" /></button>
                    <button className="row-main" onClick={() => setFollowup(f)}>
                      <span className="row-text"><span className="row-title">{f.note || 'Επικοινωνία'}</span><span className={`row-sub ${f.dueDate < today ? 'tone-neg' : f.dueDate === today ? 'tone-warn' : ''}`}>{relativeDay(f.dueDate, today)} · {formatDate(f.dueDate)}</span></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {doneF.length > 0 && (
              <details className="disclosure">
                <summary>Ολοκληρωμένες ({doneF.length})</summary>
                <ul className="list compact">
                  {doneF.map((f) => (
                    <li key={f.id} className="row is-done">
                      <button className="check" aria-label="Επαναφορά" onClick={() => store.update('followups', f.id, { done: false, doneAt: null }).catch(toastError)}><Icon name="checkCircle" /></button>
                      <button className="row-main" onClick={() => setFollowup(f)}><span className="row-title">{f.note || 'Επικοινωνία'}</span></button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </Section>

          <Section title="Στοιχεία">
            <div className="kv-list">
              <KV k="Email" v={c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : '—'} />
              <KV k="Τηλέφωνο" v={c.phone ? <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}>{c.phone}</a> : '—'} />
              <KV k="Τοποθεσία" v={[c.city, c.country].filter(Boolean).join(', ') || '—'} />
              <KV k="Ιστότοπος" v={web ? <a href={web} target="_blank" rel="noopener noreferrer">{c.website}</a> : '—'} />
              <KV k="Στο σύστημα από" v={formatDate(c.createdAt.slice(0, 10))} />
            </div>
            {c.notes && <p className="pre pad">{c.notes}</p>}
          </Section>

          {(deals.length > 0 || txs.length > 0) && (
            <Section title="Συναλλαγές">
              <ul className="list compact">
                {deals.map((d) => (
                  <li key={d.id} className="row"><a className="row-main" href={`#/deals/${d.id}`}><span className="row-text"><span className="row-title">{d.title}</span><span className="row-sub">{d.supplierId === id ? 'Προμηθευτής' : 'Αγοραστής'} · {DEAL_STATUS[d.status]}</span></span><span className="amount">{formatMoney(dealMetrics(d).revenue, d.currency)}</span></a></li>
                ))}
                {txs.map((t) => (
                  <li key={t.id} className="row"><div className="row-main static"><span className="row-text"><span className="row-title">{t.description || t.category}</span><span className="row-sub">{formatDate(t.date)}</span></span><span className={`amount ${t.kind === 'income' ? 'tone-pos' : ''}`}>{t.kind === 'income' ? '+' : '−'}{formatMoney(t.amount, t.currency)}</span></div></li>
                ))}
              </ul>
            </Section>
          )}
        </div>

        <Section title="Ιστορικό επικοινωνίας" action={interactions.length > 0 ? <Button size="sm" variant="plain" icon="download" aria-label="Εξαγωγή ιστορικού CSV" onClick={() => exportCsv('interactions', 'excel-gr', interactions)} /> : undefined}>
          {interactions.length === 0 ? (
            <Empty title="Χωρίς καταγραφές" text="Καταγράψτε κλήσεις, συναντήσεις και μηνύματα για να έχετε πλήρη εικόνα της σχέσης." action={<Button icon="plus" onClick={() => setInteraction('new')}>Καταγραφή</Button>} />
          ) : (
            <ol className="timeline">
              {interactions.map((i) => (
                <li key={i.id}>
                  <button className="timeline-item" onClick={() => setInteraction(i)}>
                    <span className="timeline-meta">{formatDate(i.date)} · {CHANNEL[i.channel]}</span>
                    {i.summary && <span className="pre">{i.summary}</span>}
                    {i.outcome && <span className="timeline-outcome">→ {i.outcome}</span>}
                  </button>
                </li>
              ))}
            </ol>
          )}
        </Section>
      </div>

      {editing && <ContactForm editing={c} onClose={() => setEditing(false)} />}
      {interaction && <InteractionForm contactId={id} editing={interaction === 'new' ? null : interaction} onClose={() => setInteraction(null)} />}
      {followup && <FollowUpForm contactId={id} editing={followup === 'new' ? null : followup} onClose={() => setFollowup(null)} />}
    </div>
  );
}

function InteractionForm({ contactId, editing, onClose }: { contactId: string; editing: Interaction | null; onClose: () => void }) {
  const f = useForm({ contactId, date: editing?.date ?? todayIso(), channel: editing?.channel ?? ('call' as InteractionChannel), summary: editing?.summary ?? '', outcome: editing?.outcome ?? '' });
  const v = f.values;
  const save = async () => (await saveRecord('interactions', editing?.id ?? null, v, f.setErrors)) && onClose();
  return (
    <Sheet open onClose={onClose} title={editing ? 'Επικοινωνία' : 'Νέα επικοινωνία'} footer={
      <>
        {editing && <Button variant="danger" icon="trash" aria-label="Διαγραφή" onClick={async () => (await deleteRecord('interactions', editing.id, `${CHANNEL[editing.channel]} ${formatDate(editing.date)}`)) && onClose()} />}
        <span className="spacer" />
        <Button onClick={onClose}>Άκυρο</Button>
        <Button variant="primary" onClick={save}>Αποθήκευση</Button>
      </>
    }>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="form-row">
          <DateInput label="Ημερομηνία" required value={v.date} onChange={(x) => f.set('date', x)} error={f.errors.date} />
          <Select label="Κανάλι" value={v.channel} onChange={(x) => f.set('channel', x)} options={Object.entries(CHANNEL).map(([value, label]) => ({ value: value as InteractionChannel, label }))} />
        </div>
        <TextArea label="Τι συζητήθηκε" rows={4} value={v.summary} onChange={(x) => f.set('summary', x)} error={f.errors.summary} />
        <TextInput label="Αποτέλεσμα / επόμενο βήμα" value={v.outcome} onChange={(x) => f.set('outcome', x)} error={f.errors.outcome} />
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

function FollowUpForm({ contactId, editing, onClose }: { contactId: string; editing: FollowUp | null; onClose: () => void }) {
  const today = todayIso();
  const f = useForm({ contactId, dueDate: editing?.dueDate ?? addDays(today, 7), note: editing?.note ?? '', done: editing?.done ?? false, doneAt: editing?.doneAt ?? null });
  const v = f.values;
  const save = async () => (await saveRecord('followups', editing?.id ?? null, v, f.setErrors)) && onClose();
  const quick: [string, number][] = [['Αύριο', 1], ['Σε 3 ημέρες', 3], ['Σε 1 εβδομάδα', 7], ['Σε 2 εβδομάδες', 14], ['Σε 1 μήνα', 30]];
  return (
    <Sheet open onClose={onClose} title={editing ? 'Υπενθύμιση' : 'Νέα υπενθύμιση'} footer={
      <>
        {editing && <Button variant="danger" icon="trash" aria-label="Διαγραφή" onClick={async () => (await deleteRecord('followups', editing.id, editing.note || 'υπενθύμιση')) && onClose()} />}
        <span className="spacer" />
        <Button onClick={onClose}>Άκυρο</Button>
        <Button variant="primary" onClick={save}>Αποθήκευση</Button>
      </>
    }>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextInput label="Ενέργεια" value={v.note} onChange={(x) => f.set('note', x)} error={f.errors.note} placeholder="π.χ. Αποστολή προσφοράς, επιβεβαίωση παραγγελίας" />
        <DateInput label="Προθεσμία" required value={v.dueDate} onChange={(x) => f.set('dueDate', x)} error={f.errors.dueDate} />
        <div className="chips">
          {quick.map(([l, d]) => <button type="button" key={l} className={`chip ${v.dueDate === addDays(today, d) ? 'on' : ''}`} onClick={() => f.set('dueDate', addDays(today, d))}>{l}</button>)}
        </div>
        <p className="field-hint">Οι υπενθυμίσεις εμφανίζονται στο Κέντρο Ελέγχου. Ειδοποιήσεις push δεν υποστηρίζονται ακόμη.</p>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
