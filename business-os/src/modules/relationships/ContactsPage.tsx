import { useMemo, useState } from 'react';
import { navigate, useCollection, useForm } from '../../app/hooks';
import { deleteRecord, exportCsv, saveRecord } from '../../app/actions';
import { matches, relativeDay, todayIso } from '../../core/util';
import type { Contact, ContactKind } from '../../core/types';
import { Badge, Button, Empty, PageHeader, SearchField, Section, Select, Sheet, TextArea, TextInput } from '../../ui/primitives';
import { Icon } from '../../ui/icons';
import { CONTACT_KIND, CONTACT_KIND_PLURAL } from '../../ui/labels';

const KINDS = Object.keys(CONTACT_KIND) as ContactKind[];

export function ContactsPage() {
  const contacts = useCollection('contacts');
  const followups = useCollection('followups');
  const interactions = useCollection('interactions');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<ContactKind | 'all'>('all');
  const [creating, setCreating] = useState(false);
  const today = todayIso();

  const meta = useMemo(() => {
    const next = new Map<string, string>();
    for (const f of followups) if (!f.done && (!next.has(f.contactId) || f.dueDate < next.get(f.contactId)!)) next.set(f.contactId, f.dueDate);
    const last = new Map<string, string>();
    for (const i of interactions) if (!last.has(i.contactId) || i.date > last.get(i.contactId)!) last.set(i.contactId, i.date);
    return { next, last };
  }, [followups, interactions]);

  const rows = useMemo(
    () =>
      contacts
        .filter((c) => kind === 'all' || c.kind === kind)
        .filter((c) => matches(q, c.name, c.company, c.email, c.phone, c.city, c.country, c.tags.join(' ')))
        .sort((a, b) => a.name.localeCompare(b.name, 'el')),
    [contacts, q, kind],
  );
  const counts = useMemo(() => Object.fromEntries(KINDS.map((k) => [k, contacts.filter((c) => c.kind === k).length])), [contacts]);
  const overdue = followups.filter((f) => !f.done && f.dueDate <= today).length;

  return (
    <div className="page">
      <PageHeader
        title="Σχέσεις"
        subtitle={overdue ? <span className="tone-warn">{overdue} υπενθυμίσεις για σήμερα ή εκπρόθεσμες</span> : 'Πελάτες, προμηθευτές, επενδυτές, συνεργάτες και επαφές'}
        actions={<>
          {contacts.length > 0 && <Button icon="download" aria-label="Εξαγωγή CSV" onClick={() => exportCsv('contacts')} />}
          <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Νέα επαφή</Button>
        </>}
      />
      {contacts.length > 0 && (
        <div className="toolbar">
          <SearchField value={q} onChange={setQ} placeholder="Όνομα, εταιρεία, πόλη, ετικέτα" />
          <div className="chips scroll-x" role="radiogroup" aria-label="Κατηγορία">
            <button role="radio" aria-checked={kind === 'all'} className={`chip ${kind === 'all' ? 'on' : ''}`} onClick={() => setKind('all')}>Όλες <span className="muted">{contacts.length}</span></button>
            {KINDS.map((k) => (
              <button key={k} role="radio" aria-checked={kind === k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{CONTACT_KIND_PLURAL[k]} <span className="muted">{counts[k]}</span></button>
            ))}
          </div>
        </div>
      )}
      <Section>
        {contacts.length === 0 ? (
          <Empty title="Καμία επαφή" text="Οργανώστε πελάτες, προμηθευτές και συνεργάτες, με ιστορικό επικοινωνίας και υπενθυμίσεις." action={<Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Νέα επαφή</Button>} />
        ) : rows.length === 0 ? (
          <Empty title="Κανένα αποτέλεσμα" />
        ) : (
          <ul className="list">
            {rows.map((c) => {
              const due = meta.next.get(c.id);
              return (
                <li key={c.id} className="row">
                  <a className="row-main with-lead" href={`#/contacts/${c.id}`}>
                    <span className="avatar" aria-hidden="true">{initials(c.name)}</span>
                    <span className="row-text">
                      <span className="row-title">{c.name}</span>
                      <span className="row-sub">{[c.company, CONTACT_KIND[c.kind], c.city].filter(Boolean).join(' · ')}</span>
                    </span>
                    {due && <Badge tone={due < today ? 'neg' : due === today ? 'warn' : 'neutral'}>{relativeDay(due, today)}</Badge>}
                    <Icon name="chevronRight" size={16} className="chev" />
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
      {creating && <ContactForm editing={null} onClose={() => setCreating(false)} onSaved={(c) => navigate(`/contacts/${c.id}`)} />}
    </div>
  );
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '·';
}

export function ContactForm({ editing, onClose, onSaved }: { editing: Contact | null; onClose: () => void; onSaved?: (c: Contact) => void }) {
  const f = useForm({
    name: editing?.name ?? '', kind: editing?.kind ?? ('customer' as ContactKind), company: editing?.company ?? '', role: editing?.role ?? '',
    email: editing?.email ?? '', phone: editing?.phone ?? '', country: editing?.country ?? '', city: editing?.city ?? '', website: editing?.website ?? '',
    tags: (editing?.tags ?? []).join(', '), notes: editing?.notes ?? '',
  });
  const v = f.values;
  const save = async () => {
    if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) return f.setErrors({ email: 'Μη έγκυρη διεύθυνση email.' });
    const rec = await saveRecord('contacts', editing?.id ?? null, v, f.setErrors);
    if (rec) {
      onSaved?.(rec);
      onClose();
    }
  };
  return (
    <Sheet open wide onClose={onClose} title={editing ? 'Επεξεργασία επαφής' : 'Νέα επαφή'} footer={
      <>
        {editing && <Button variant="danger" icon="trash" aria-label="Διαγραφή" onClick={async () => { if (await deleteRecord('contacts', editing.id, editing.name, 'Θα διαγραφούν και το ιστορικό επικοινωνίας και οι υπενθυμίσεις της.')) { onClose(); location.hash = '#/contacts'; } }} />}
        <span className="spacer" />
        <Button onClick={onClose}>Άκυρο</Button>
        <Button variant="primary" onClick={save}>Αποθήκευση</Button>
      </>
    }>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="form-row">
          <TextInput label="Ονοματεπώνυμο" required value={v.name} onChange={(x) => f.set('name', x)} error={f.errors.name} autoComplete="name" />
          <Select label="Κατηγορία" value={v.kind} onChange={(x) => f.set('kind', x)} options={KINDS.map((k) => ({ value: k, label: CONTACT_KIND[k] }))} />
        </div>
        <div className="form-row">
          <TextInput label="Εταιρεία" value={v.company} onChange={(x) => f.set('company', x)} />
          <TextInput label="Ρόλος" value={v.role} onChange={(x) => f.set('role', x)} />
        </div>
        <div className="form-row">
          <TextInput label="Email" type="email" inputMode="email" value={v.email} onChange={(x) => f.set('email', x)} error={f.errors.email} />
          <TextInput label="Τηλέφωνο" type="tel" inputMode="tel" value={v.phone} onChange={(x) => f.set('phone', x)} error={f.errors.phone} />
        </div>
        <div className="form-row three">
          <TextInput label="Χώρα" value={v.country} onChange={(x) => f.set('country', x)} />
          <TextInput label="Πόλη" value={v.city} onChange={(x) => f.set('city', x)} />
          <TextInput label="Ιστότοπος" inputMode="url" value={v.website} onChange={(x) => f.set('website', x)} />
        </div>
        <TextInput label="Ετικέτες" value={v.tags} onChange={(x) => f.set('tags', x)} hint="Χωρίστε με κόμμα" />
        <TextArea label="Σημειώσεις" rows={4} value={v.notes} onChange={(x) => f.set('notes', x)} />
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
