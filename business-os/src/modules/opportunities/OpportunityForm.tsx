import { useCollection, useForm } from '../../app/hooks';
import { deleteRecord, numStr, saveRecord } from '../../app/actions';
import type { Opportunity, OpportunityRatings, OpportunityStatus } from '../../core/types';
import { CRITERIA, DEFAULT_RATINGS } from '../../finance/scoring';
import { Button, CurrencySelect, NumberInput, RatingInput, Select, Sheet, TextArea, TextInput } from '../../ui/primitives';
import { CRITERIA_LABELS, OPPORTUNITY_STATUS } from '../../ui/labels';
import { store } from '../../core/store';

export function OpportunityForm({ editing, onClose, onSaved }: { editing: Opportunity | null; onClose: () => void; onSaved?: (o: Opportunity) => void }) {
  const f = useForm({
    title: editing?.title ?? '',
    industry: editing?.industry ?? '',
    status: editing?.status ?? ('idea' as OpportunityStatus),
    description: editing?.description ?? '',
    ratings: editing?.ratings ?? { ...DEFAULT_RATINGS },
    capitalRequired: numStr(editing?.capitalRequired),
    currency: editing?.currency ?? store.getSettings().baseCurrency,
    expectedMonthlyRevenue: numStr(editing?.expectedMonthlyRevenue),
    expectedMarginPct: numStr(editing?.expectedMarginPct),
    marketNotes: editing?.marketNotes ?? '',
    competitionNotes: editing?.competitionNotes ?? '',
    riskNotes: editing?.riskNotes ?? '',
    sources: editing?.sources ?? '',
    tags: (editing?.tags ?? []).join(', '),
    industryId: editing?.industryId ?? '',
  });
  const industries = useCollection('industries');
  const v = f.values;
  const setRating = (k: keyof OpportunityRatings, n: number) => f.set('ratings', { ...v.ratings, [k]: n } as OpportunityRatings);
  const save = async () => {
    const rec = await saveRecord('opportunities', editing?.id ?? null, v, f.setErrors);
    if (rec) {
      onSaved?.(rec);
      onClose();
    }
  };

  return (
    <Sheet open wide onClose={onClose} title={editing ? 'Επεξεργασία ευκαιρίας' : 'Νέα ευκαιρία'} footer={
      <>
        {editing && <Button variant="danger" icon="trash" aria-label="Διαγραφή" onClick={async () => { if (await deleteRecord('opportunities', editing.id, editing.title)) { onClose(); location.hash = '#/opportunities'; } }} />}
        <span className="spacer" />
        <Button onClick={onClose}>Άκυρο</Button>
        <Button variant="primary" onClick={save}>Αποθήκευση</Button>
      </>
    }>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextInput label="Τίτλος" required value={v.title} onChange={(x) => f.set('title', x)} error={f.errors.title} placeholder="π.χ. Εισαγωγή κεραμικών πλακιδίων από Ισπανία" />
        <div className="form-row">
          <TextInput label="Κλάδος" value={v.industry} onChange={(x) => f.set('industry', x)} />
          <Select label="Κατάσταση" value={v.status} onChange={(x) => f.set('status', x)} options={Object.entries(OPPORTUNITY_STATUS).map(([value, label]) => ({ value: value as OpportunityStatus, label }))} />
        </div>
        {industries.length > 0 && (
          <Select label="Συνδεδεμένος κλάδος (Αγορά)" value={v.industryId} onChange={(x) => { f.set('industryId', x); const ind = industries.find((i) => i.id === x); if (ind && !v.industry) f.set('industry', ind.name); }} options={[{ value: '', label: '—' }, ...industries.map((i) => ({ value: i.id, label: i.name }))]} hint="Φέρνει στη σελίδα της ευκαιρίας τους ανταγωνιστές και τα ευρήματα του κλάδου." />
        )}
        <TextArea label="Περιγραφή" value={v.description} onChange={(x) => f.set('description', x)} />

        <fieldset className="fieldset">
          <legend>Αξιολόγηση (1–5, το 5 είναι πάντα το ευνοϊκό)</legend>
          <div className="ratings-grid">
            {CRITERIA.map((k) => (
              <RatingInput key={k} label={CRITERIA_LABELS[k].label} low={CRITERIA_LABELS[k].low} high={CRITERIA_LABELS[k].high} value={v.ratings[k]} onChange={(n) => setRating(k, n)} error={f.errors[`ratings.${k}`]} />
            ))}
          </div>
        </fieldset>

        <fieldset className="fieldset">
          <legend>Οικονομικές εκτιμήσεις (δικές σας)</legend>
          <div className="form-row three">
            <NumberInput label="Απαιτούμενο κεφάλαιο" value={v.capitalRequired} onChange={(x) => f.set('capitalRequired', x)} error={f.errors.capitalRequired} placeholder="" />
            <NumberInput label="Μηνιαία έσοδα" value={v.expectedMonthlyRevenue} onChange={(x) => f.set('expectedMonthlyRevenue', x)} error={f.errors.expectedMonthlyRevenue} placeholder="" />
            <NumberInput label="Καθαρό περιθώριο" suffix="%" value={v.expectedMarginPct} onChange={(x) => f.set('expectedMarginPct', x)} error={f.errors.expectedMarginPct} placeholder="" />
          </div>
          <CurrencySelect value={v.currency} onChange={(x) => f.set('currency', x)} className="narrow" />
        </fieldset>

        <TextArea label="Ζήτηση αγοράς — στοιχεία & ενδείξεις" value={v.marketNotes} onChange={(x) => f.set('marketNotes', x)} />
        <TextArea label="Ανταγωνισμός" value={v.competitionNotes} onChange={(x) => f.set('competitionNotes', x)} />
        <TextArea label="Κίνδυνοι" value={v.riskNotes} onChange={(x) => f.set('riskNotes', x)} />
        <TextArea label="Πηγές" value={v.sources} onChange={(x) => f.set('sources', x)} placeholder="Σύνδεσμοι, μελέτες, συνομιλίες — από πού προέρχεται κάθε στοιχείο" />
        <TextInput label="Ετικέτες" value={v.tags} onChange={(x) => f.set('tags', x)} hint="Χωρίστε με κόμμα" />
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
