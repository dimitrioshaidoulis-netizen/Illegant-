/** Greek labels for enumerations — the single source for UI wording of stored codes. */
import type { ObjectiveStatus, Priority3, ProjectStatus, TaskStatus } from '../core/types';
import type { Confidence, IndustryStatus, InsightKind, Positioning, SourceKind, TrendDirection } from '../core/types';
import type { CalculatorKind, ContactKind, DealStatus, InteractionChannel, OpportunityRatings, OpportunityStatus, PriorityHorizon } from '../core/types';

export const OPPORTUNITY_STATUS: Record<OpportunityStatus, string> = {
  idea: 'Ιδέα', researching: 'Έρευνα', validating: 'Επικύρωση', pursuing: 'Σε εξέλιξη', paused: 'Σε αναμονή', rejected: 'Απορρίφθηκε', launched: 'Ξεκίνησε',
};

export const CRITERIA_LABELS: Record<keyof OpportunityRatings, { label: string; low: string; high: string }> = {
  demand: { label: 'Ζήτηση αγοράς', low: 'Αδύναμη', high: 'Ισχυρή' },
  competition: { label: 'Ανταγωνισμός', low: 'Έντονος', high: 'Ελάχιστος' },
  capital: { label: 'Ανάγκη κεφαλαίου', low: 'Πολύ υψηλή', high: 'Πολύ χαμηλή' },
  risk: { label: 'Κίνδυνος', low: 'Πολύ υψηλός', high: 'Πολύ χαμηλός' },
  margin: { label: 'Περιθώριο κέρδους', low: 'Χαμηλό', high: 'Υψηλό' },
  fit: { label: 'Ταίριασμα με εμένα', low: 'Αδύναμο', high: 'Ισχυρό' },
  scalability: { label: 'Κλιμάκωση', low: 'Δύσκολη', high: 'Εύκολη' },
  speed: { label: 'Ταχύτητα σε έσοδα', low: 'Αργή', high: 'Γρήγορη' },
};

export const DEAL_STATUS: Record<DealStatus, string> = {
  draft: 'Πρόχειρο', negotiating: 'Διαπραγμάτευση', agreed: 'Συμφωνήθηκε', completed: 'Ολοκληρώθηκε', cancelled: 'Ακυρώθηκε',
};

export const CONTACT_KIND: Record<ContactKind, string> = {
  customer: 'Πελάτης', supplier: 'Προμηθευτής', investor: 'Επενδυτής', partner: 'Συνεργάτης', professional: 'Επαγγελματική επαφή',
};
export const CONTACT_KIND_PLURAL: Record<ContactKind, string> = {
  customer: 'Πελάτες', supplier: 'Προμηθευτές', investor: 'Επενδυτές', partner: 'Συνεργάτες', professional: 'Επαγγελματίες',
};

export const CHANNEL: Record<InteractionChannel, string> = {
  call: 'Κλήση', email: 'Email', meeting: 'Συνάντηση', message: 'Μήνυμα', other: 'Άλλο',
};

export const HORIZON: Record<PriorityHorizon, string> = { today: 'Σήμερα', week: 'Εβδομάδα', month: 'Μήνας' };

export const CALCULATOR: Record<CalculatorKind, string> = {
  profit: 'Κέρδος & περιθώριο', breakeven: 'Νεκρό σημείο', roi: 'Απόδοση επένδυσης', cashflow: 'Ταμειακές ροές', pricing: 'Τιμολόγηση', scenarios: 'Σενάρια',
};

export const COLLECTION_LABEL: Record<string, string> = {
  opportunities: 'Ευκαιρίες', transactions: 'Κινήσεις', calculations: 'Υπολογισμοί', deals: 'Συμφωνίες', contacts: 'Επαφές',
  interactions: 'Επικοινωνίες', followups: 'Υπενθυμίσεις', priorities: 'Προτεραιότητες', decisions: 'Αποφάσεις', system: 'Σύστημα',
  sources: 'Πηγές', industries: 'Κλάδοι', competitors: 'Ανταγωνιστές', insights: 'Τάσεις & ευρήματα',
  objectives: 'Στόχοι', projects: 'Έργα', milestones: 'Ορόσημα', tasks: 'Εργασίες', reviews: 'Ανασκοπήσεις',
};

export const ACTION_LABEL: Record<string, string> = {
  create: 'Δημιουργία', update: 'Ενημέρωση', delete: 'Διαγραφή', import: 'Εισαγωγή', restore: 'Επαναφορά',
};

/* ---------- Market Intelligence ---------- */

export const SOURCE_KIND: Record<SourceKind, string> = {
  website: 'Ιστότοπος', report: 'Έκθεση / μελέτη', statistics: 'Στατιστικά', news: 'Ειδήσεις', interview: 'Συνέντευξη', observation: 'Επιτόπια παρατήρηση', other: 'Άλλο',
};
export const RELIABILITY_HINT = ['', 'Ανεπιβεβαίωτη', 'Αδύναμη', 'Μέτρια', 'Καλή', 'Επίσημη / ελεγμένη'];
export const INDUSTRY_STATUS: Record<IndustryStatus, string> = { watching: 'Παρακολούθηση', researching: 'Έρευνα', active: 'Δραστηριοποίηση', archived: 'Αρχείο' };
export const POSITIONING: Record<Positioning, string> = { unknown: 'Άγνωστη', budget: 'Οικονομική', mid: 'Μεσαία', premium: 'Ανώτερη', luxury: 'Πολυτελής' };
export const INSIGHT_KIND: Record<InsightKind, string> = { trend: 'Τάση', insight: 'Εύρημα' };
export const DIRECTION: Record<TrendDirection, string> = { rising: 'Ανοδική', stable: 'Σταθερή', declining: 'Πτωτική', na: '—' };
export const CONFIDENCE: Record<Confidence, string> = { low: 'Χαμηλή', medium: 'Μέτρια', high: 'Υψηλή' };

/* ---------- Business Execution ---------- */
export const PROJECT_STATUS: Record<ProjectStatus, string> = { planned: 'Σχεδιασμός', active: 'Σε εξέλιξη', onhold: 'Σε αναμονή', done: 'Ολοκληρώθηκε', cancelled: 'Ακυρώθηκε' };
export const PRIORITY: Record<Priority3, string> = { high: 'Υψηλή', normal: 'Κανονική', low: 'Χαμηλή' };
export const TASK_STATUS: Record<TaskStatus, string> = { todo: 'Προς υλοποίηση', doing: 'Σε εξέλιξη', done: 'Ολοκληρώθηκε' };
export const OBJECTIVE_STATUS: Record<ObjectiveStatus, string> = { active: 'Ενεργός', achieved: 'Επιτεύχθηκε', dropped: 'Εγκαταλείφθηκε' };
export const HEALTH: Record<string, [string, 'pos' | 'neg' | 'warn' | 'neutral' | 'accent']> = {
  done: ['Ολοκληρώθηκε', 'pos'], closed: ['Κλειστό', 'neutral'], overdue: ['Εκπρόθεσμο', 'neg'], 'at-risk': ['Σε κίνδυνο', 'warn'],
  'on-track': ['Εντός πλάνου', 'accent'], 'no-dates': ['Χωρίς ημερομηνίες', 'neutral'], unmeasured: ['Χωρίς εργασίες', 'neutral'],
};
