import { useCollection, useForm } from '../../app/hooks';
import { deleteRecord, numStr, saveRecord } from '../../app/actions';
import { store } from '../../core/store';
import { countReferrers } from '../../core/references';
import { todayIso } from '../../core/util';
import type {
  Competitor, Confidence, Industry, IndustryStatus, InsightKind, MarketInsight, Positioning, PriceObservation, Rating, ResearchSource, SourceKind, TrendDirection,
} from '../../core/types';
import { Button, ChipPicker, CurrencySelect, DateInput, NumberInput, RatingInput, Segmented, Select, Sheet, TextArea, TextInput, toast, toastError } from '../../ui/primitives';
import { CONFIDENCE, DIRECTION, INDUSTRY_STATUS, INSIGHT_KIND, POSITIONING, RELIABILITY_HINT, SOURCE_KIND } from '../../ui/labels';

const enumOpts = <T extends string>(m: Record<T, string>) => (Object.keys(m) as T[]).map((value) => ({ value, label: m[value] }));

function DeleteButton({ c, id, label, after }: { c: 'sources' | 'industries' | 'competitors' | 'insights'; id: string; label: string; after: () => void }) {
  return (
    <Button
      variant="danger"
      icon="trash"
      aria-label="Διαγραφή"
      onClick={async () => {
        const n = countReferrers(store.snapshot().data, c, id);
        if (await deleteRecord(c, id, label, n ? `Χρησιμοποιείται σε ${n} ${n === 1 ? 'εγγραφή' : 'εγγραφές'}· οι συνδέσεις θα αφαιρεθούν, οι εγγραφές θα παραμείνουν.` : '')) after();
      }}
    />
  );
}

function Foot({ onClose, onSave, del }: { onClose: () => void; onSave: () => void; del?: React.ReactNode }) {
  return (
    <>
      {del}
      <span className="spacer" />
      <Button onClick={onClose}>Άκυρο</Button>
      <Button variant="primary" onClick={onSave}>Αποθήκευση</Button>
    </>
  );
}

/* ---------------- Source ---------------- */

export function SourceForm({ editing, onClose, onSaved }: { editing: ResearchSource | null; onClose: () => void; onSaved?: (s: ResearchSource) => void }) {
  const f = useForm({
    title: editing?.title ?? '', kind: editing?.kind ?? ('website' as SourceKind), url: editing?.url ?? '', publisher: editing?.publisher ?? '',
    publishedAt: editing?.publishedAt ?? '', accessedAt: editing?.accessedAt ?? todayIso(), reliability: editing?.reliability ?? (3 as Rating), notes: editing?.notes ?? '',
  });
  const v = f.values;
  const save = async () => {
    const r = await saveRecord('sources', editing?.id ?? null, v, f.setErrors);
    if (r) {
      onSaved?.(r);
      onClose();
    }
  };
  return (
    <Sheet open onClose={onClose} title={editing ? 'Πηγή' : 'Νέα πηγή'} footer={<Foot onClose={onClose} onSave={save} del={editing && <DeleteButton c="sources" id={editing.id} label={editing.title} after={onClose} />} />}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextInput label="Τίτλος" required value={v.title} onChange={(x) => f.set('title', x)} error={f.errors.title} placeholder="π.χ. ΕΛΣΤΑΤ — Έρευνα Οικογενειακών Προϋπολογισμών 2025" />
        <div className="form-row">
          <Select label="Είδος" value={v.kind} onChange={(x) => f.set('kind', x)} options={enumOpts(SOURCE_KIND)} />
          <TextInput label="Εκδότης / φορέας" value={v.publisher} onChange={(x) => f.set('publisher', x)} />
        </div>
        <TextInput label="Σύνδεσμος" inputMode="url" value={v.url} onChange={(x) => f.set('url', x)} error={f.errors.url} placeholder="https://…" />
        <div className="form-row">
          <DateInput label="Ημ. δημοσίευσης" value={v.publishedAt ?? ''} onChange={(x) => f.set('publishedAt', x)} error={f.errors.publishedAt} />
          <DateInput label="Ημ. πρόσβασης" value={v.accessedAt ?? ''} onChange={(x) => f.set('accessedAt', x)} error={f.errors.accessedAt} />
        </div>
        <RatingInput label="Αξιοπιστία" low="Ανεπιβεβαίωτη" high="Επίσημη" value={v.reliability} onChange={(x) => f.set('reliability', x as Rating)} />
        <p className="field-hint">{RELIABILITY_HINT[v.reliability]} — 5: επίσημα στατιστικά / ελεγμένα στοιχεία · 3: αξιόπιστο μέσο ή κλαδική έκθεση · 1: φήμη, μη επαληθευμένο.</p>
        <TextArea label="Σημειώσεις" value={v.notes} onChange={(x) => f.set('notes', x)} placeholder="Τι ακριβώς τεκμηριώνει, περιορισμοί, μεθοδολογία" />
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

/* ---------------- Industry ---------------- */

export function IndustryForm({ editing, onClose, onSaved }: { editing: Industry | null; onClose: () => void; onSaved?: (i: Industry) => void }) {
  const f = useForm({
    name: editing?.name ?? '', status: editing?.status ?? ('researching' as IndustryStatus), summary: editing?.summary ?? '', customers: editing?.customers ?? '',
    marketSize: editing?.marketSize ?? '', growth: editing?.growth ?? '', regulation: editing?.regulation ?? '', successFactors: editing?.successFactors ?? '',
    tags: (editing?.tags ?? []).join(', '),
  });
  const v = f.values;
  const save = async () => {
    const r = await saveRecord('industries', editing?.id ?? null, v, f.setErrors);
    if (r) {
      onSaved?.(r);
      onClose();
    }
  };
  return (
    <Sheet open wide onClose={onClose} title={editing ? 'Επεξεργασία κλάδου' : 'Νέος κλάδος'} footer={<Foot onClose={onClose} onSave={save} del={editing && <DeleteButton c="industries" id={editing.id} label={editing.name} after={() => { onClose(); location.hash = '#/market/industries'; }} />} />}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="form-row">
          <TextInput label="Κλάδος" required value={v.name} onChange={(x) => f.set('name', x)} error={f.errors.name} placeholder="π.χ. Εισαγωγή δομικών υλικών" />
          <Select label="Κατάσταση" value={v.status} onChange={(x) => f.set('status', x)} options={enumOpts(INDUSTRY_STATUS)} />
        </div>
        <TextArea label="Σύνοψη" value={v.summary} onChange={(x) => f.set('summary', x)} />
        <TextArea label="Πελάτες & ανάγκες" value={v.customers} onChange={(x) => f.set('customers', x)} placeholder="Ποιοι αγοράζουν, τι πληρώνουν, πώς αποφασίζουν" />
        <div className="callout callout-info">Γράψτε αριθμούς μόνο μαζί με την πηγή τους (π.χ. «≈ 120 εκ. € το 2025 — ΕΛΣΤΑΤ»). Η εφαρμογή δεν συμπληρώνει ούτε εκτιμά στοιχεία αγοράς.</div>
        <div className="form-row">
          <TextArea label="Μέγεθος αγοράς" value={v.marketSize} onChange={(x) => f.set('marketSize', x)} />
          <TextArea label="Ανάπτυξη" value={v.growth} onChange={(x) => f.set('growth', x)} />
        </div>
        <TextArea label="Ρυθμιστικό πλαίσιο" value={v.regulation} onChange={(x) => f.set('regulation', x)} placeholder="Άδειες, πιστοποιήσεις, τελωνεία, φορολογία" />
        <TextArea label="Κρίσιμοι παράγοντες επιτυχίας" value={v.successFactors} onChange={(x) => f.set('successFactors', x)} />
        <TextInput label="Ετικέτες" value={v.tags} onChange={(x) => f.set('tags', x)} hint="Χωρίστε με κόμμα" />
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

/* ---------------- Competitor ---------------- */

export function CompetitorForm({ editing, onClose, onSaved, presetIndustryId }: { editing: Competitor | null; onClose: () => void; onSaved?: (c: Competitor) => void; presetIndustryId?: string }) {
  const industries = useCollection('industries');
  const opps = useCollection('opportunities');
  const f = useForm({
    name: editing?.name ?? '', industryId: editing?.industryId ?? presetIndustryId ?? '', website: editing?.website ?? '', country: editing?.country ?? '', city: editing?.city ?? '',
    positioning: editing?.positioning ?? ('unknown' as Positioning), channels: (editing?.channels ?? []).join(', '), offering: editing?.offering ?? '',
    strengths: editing?.strengths ?? '', weaknesses: editing?.weaknesses ?? '', threatLevel: editing?.threatLevel ?? (3 as Rating),
    prices: editing?.prices ?? [], opportunityIds: editing?.opportunityIds ?? [], notes: editing?.notes ?? '', tags: (editing?.tags ?? []).join(', '),
  });
  const v = f.values;
  const save = async () => {
    const r = await saveRecord('competitors', editing?.id ?? null, v, f.setErrors);
    if (r) {
      onSaved?.(r);
      onClose();
    }
  };
  return (
    <Sheet open wide onClose={onClose} title={editing ? 'Επεξεργασία ανταγωνιστή' : 'Νέος ανταγωνιστής'} footer={<Foot onClose={onClose} onSave={save} del={editing && <DeleteButton c="competitors" id={editing.id} label={editing.name} after={() => { onClose(); location.hash = '#/market/competitors'; }} />} />}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="form-row">
          <TextInput label="Επωνυμία" required value={v.name} onChange={(x) => f.set('name', x)} error={f.errors.name} />
          <Select label="Κλάδος" value={v.industryId} onChange={(x) => f.set('industryId', x)} options={[{ value: '', label: '—' }, ...industries.map((i) => ({ value: i.id, label: i.name }))]} />
        </div>
        <div className="form-row three">
          <TextInput label="Ιστότοπος" inputMode="url" value={v.website} onChange={(x) => f.set('website', x)} error={f.errors.website} />
          <TextInput label="Χώρα" value={v.country} onChange={(x) => f.set('country', x)} />
          <TextInput label="Πόλη" value={v.city} onChange={(x) => f.set('city', x)} />
        </div>
        <div className="form-row">
          <Select label="Τοποθέτηση τιμής" value={v.positioning} onChange={(x) => f.set('positioning', x)} options={enumOpts(POSITIONING)} />
          <TextInput label="Κανάλια πώλησης" value={v.channels} onChange={(x) => f.set('channels', x)} hint="π.χ. e-shop, χονδρική, Skroutz — χωρίστε με κόμμα" />
        </div>
        <RatingInput label="Επίπεδο απειλής" low="Αμελητέο" high="Άμεσο & ισχυρό" value={v.threatLevel} onChange={(x) => f.set('threatLevel', x as Rating)} />
        <TextArea label="Προϊόντα / υπηρεσίες" value={v.offering} onChange={(x) => f.set('offering', x)} />
        <div className="form-row">
          <TextArea label="Δυνατά σημεία" value={v.strengths} onChange={(x) => f.set('strengths', x)} />
          <TextArea label="Αδύναμα σημεία" value={v.weaknesses} onChange={(x) => f.set('weaknesses', x)} />
        </div>
        <ChipPicker label="Σχετικές ευκαιρίες" options={opps.map((o) => ({ value: o.id, label: o.title }))} value={v.opportunityIds} onChange={(x) => f.set('opportunityIds', x)} empty="Δεν υπάρχουν ευκαιρίες ακόμη." />
        <TextArea label="Σημειώσεις" value={v.notes} onChange={(x) => f.set('notes', x)} />
        <TextInput label="Ετικέτες" value={v.tags} onChange={(x) => f.set('tags', x)} hint="Χωρίστε με κόμμα" />
        {!editing && <p className="field-hint">Οι τιμές του ανταγωνιστή καταγράφονται από τη σελίδα του, μετά την αποθήκευση.</p>}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

/* ---------------- Price observation (edits one item of competitor.prices) ---------------- */

export function PriceForm({ competitor, index, onClose }: { competitor: Competitor; index: number | null; onClose: () => void }) {
  const sources = useCollection('sources');
  const existing = index === null ? null : competitor.prices[index];
  const last = competitor.prices[competitor.prices.length - 1];
  const f = useForm({
    item: existing?.item ?? '', price: numStr(existing?.price), currency: existing?.currency ?? last?.currency ?? store.getSettings().baseCurrency,
    date: existing?.date ?? todayIso(), vatIncluded: existing?.vatIncluded ?? true, sourceId: existing?.sourceId ?? '', note: existing?.note ?? '',
  });
  const v = f.values;
  const items = [...new Set(competitor.prices.map((p) => p.item))];
  const write = async (prices: PriceObservation[] | Record<string, unknown>[], msg: string) => {
    const r = await saveRecord('competitors', competitor.id, { prices }, (errs) => {
      // Map list-level errors ("prices.3.price") back onto this form's fields.
      const i = index ?? competitor.prices.length;
      const mine: Record<string, string> = {};
      for (const [k, m] of Object.entries(errs)) {
        const hit = new RegExp(`^prices\\.${i}\\.(\\w+)$`).exec(k);
        if (hit) mine[hit[1]] = m;
      }
      f.setErrors(mine);
    });
    if (r) {
      if (msg) toast(msg);
      onClose();
    }
  };
  const save = () => {
    const next: Record<string, unknown>[] = competitor.prices.map((p) => ({ ...p }));
    if (index === null) next.push(v);
    else next[index] = v;
    write(next, '');
  };
  const remove = () => write(competitor.prices.filter((_, i) => i !== index), 'Η τιμή διαγράφηκε').catch(toastError);
  return (
    <Sheet open onClose={onClose} title={index === null ? `Τιμή — ${competitor.name}` : 'Επεξεργασία τιμής'} footer={<Foot onClose={onClose} onSave={save} del={index !== null && <Button variant="danger" icon="trash" aria-label="Διαγραφή τιμής" onClick={remove} />} />}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextInput label="Προϊόν / υπηρεσία" required value={v.item} onChange={(x) => f.set('item', x)} error={f.errors.item} hint="Χρησιμοποιήστε το ίδιο όνομα σε όλους τους ανταγωνιστές για να συγκρίνονται." />
        {items.length > 0 && <div className="chips">{items.slice(0, 8).map((it) => <button type="button" key={it} className={`chip ${v.item === it ? 'on' : ''}`} onClick={() => f.set('item', it)}>{it}</button>)}</div>}
        <div className="form-row">
          <NumberInput label="Τιμή" required value={v.price} onChange={(x) => f.set('price', x)} error={f.errors.price} />
          <CurrencySelect value={v.currency} onChange={(x) => f.set('currency', x)} />
        </div>
        <Segmented label="ΦΠΑ" value={v.vatIncluded ? 'gross' : 'net'} onChange={(x) => f.set('vatIncluded', x === 'gross')} options={[{ value: 'gross', label: 'Με ΦΠΑ' }, { value: 'net', label: 'Χωρίς ΦΠΑ' }]} />
        <DateInput label="Ημερομηνία παρατήρησης" required value={v.date} onChange={(x) => f.set('date', x)} error={f.errors.date} />
        <Select label="Πηγή" value={v.sourceId} onChange={(x) => f.set('sourceId', x)} options={[{ value: '', label: '— (χωρίς πηγή)' }, ...sources.map((s) => ({ value: s.id, label: s.title }))]} />
        <TextInput label="Σημείωση" value={v.note} onChange={(x) => f.set('note', x)} placeholder="π.χ. τιμή καταλόγου, προσφορά, ελάχιστη ποσότητα" />
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

/* ---------------- Trend / insight ---------------- */

export function InsightForm({ editing, onClose, preset }: { editing: MarketInsight | null; onClose: () => void; preset?: Partial<MarketInsight> }) {
  const industries = useCollection('industries');
  const sources = useCollection('sources');
  const competitors = useCollection('competitors');
  const opps = useCollection('opportunities');
  const src = editing ?? preset;
  const f = useForm({
    kind: src?.kind ?? ('insight' as InsightKind), title: src?.title ?? '', detail: src?.detail ?? '', industryId: src?.industryId ?? '',
    direction: src?.direction ?? ('na' as TrendDirection), confidence: src?.confidence ?? ('medium' as Confidence), impact: src?.impact ?? (3 as Rating),
    observedAt: src?.observedAt ?? todayIso(), sourceIds: src?.sourceIds ?? [], competitorIds: src?.competitorIds ?? [], opportunityIds: src?.opportunityIds ?? [],
    tags: (src?.tags ?? []).join(', '),
  });
  const v = f.values;
  const save = async () => (await saveRecord('insights', editing?.id ?? null, { ...v, direction: v.kind === 'trend' ? v.direction : 'na' }, f.setErrors)) && onClose();
  return (
    <Sheet open wide onClose={onClose} title={editing ? (v.kind === 'trend' ? 'Τάση' : 'Εύρημα') : 'Νέα τάση ή εύρημα'} footer={<Foot onClose={onClose} onSave={save} del={editing && <DeleteButton c="insights" id={editing.id} label={editing.title} after={onClose} />} />}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Segmented label="Είδος" value={v.kind} onChange={(x) => f.set('kind', x)} options={enumOpts(INSIGHT_KIND)} />
        <TextInput label="Τίτλος" required value={v.title} onChange={(x) => f.set('title', x)} error={f.errors.title} placeholder={v.kind === 'trend' ? 'π.χ. Αύξηση ζήτησης για βιολογικά τρόφιμα' : 'π.χ. Οι χονδρέμποροι πληρώνουν σε 90 ημέρες'} />
        <TextArea label="Ανάλυση" rows={4} value={v.detail} onChange={(x) => f.set('detail', x)} placeholder="Τι δείχνουν τα στοιχεία και τι σημαίνει για εσάς" />
        <ChipPicker label="Πηγές" options={sources.map((s) => ({ value: s.id, label: s.title }))} value={v.sourceIds} onChange={(x) => f.set('sourceIds', x)} empty="Δεν υπάρχουν πηγές. Προσθέστε από την καρτέλα «Πηγές»." hint={v.sourceIds.length === 0 ? 'Χωρίς πηγή, το εύρημα θα επισημαίνεται ως μη τεκμηριωμένο.' : undefined} />
        <div className="form-row">
          <Select label="Κλάδος" value={v.industryId} onChange={(x) => f.set('industryId', x)} options={[{ value: '', label: '—' }, ...industries.map((i) => ({ value: i.id, label: i.name }))]} />
          <DateInput label="Ημερομηνία" required value={v.observedAt} onChange={(x) => f.set('observedAt', x)} error={f.errors.observedAt} hint="Πότε ίσχυε / καταγράφηκε" />
        </div>
        <div className="form-row">
          {v.kind === 'trend' && <Select label="Κατεύθυνση" value={v.direction} onChange={(x) => f.set('direction', x)} options={enumOpts(DIRECTION).filter((o) => o.value !== 'na')} />}
          <Select label="Βεβαιότητα" value={v.confidence} onChange={(x) => f.set('confidence', x)} options={enumOpts(CONFIDENCE)} />
        </div>
        <RatingInput label="Επίδραση στην επιχείρηση" low="Μικρή" high="Πολύ μεγάλη" value={v.impact} onChange={(x) => f.set('impact', x as Rating)} />
        <ChipPicker label="Ανταγωνιστές" options={competitors.map((c) => ({ value: c.id, label: c.name }))} value={v.competitorIds} onChange={(x) => f.set('competitorIds', x)} empty="Δεν υπάρχουν ανταγωνιστές ακόμη." />
        <ChipPicker label="Ευκαιρίες" options={opps.map((o) => ({ value: o.id, label: o.title }))} value={v.opportunityIds} onChange={(x) => f.set('opportunityIds', x)} empty="Δεν υπάρχουν ευκαιρίες ακόμη." />
        <TextInput label="Ετικέτες" value={v.tags} onChange={(x) => f.set('tags', x)} hint="Χωρίστε με κόμμα" />
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
