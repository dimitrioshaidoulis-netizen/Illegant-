/**
 * Declarative schemas. One description per collection drives:
 *   - input validation & coercion (forms, CSV import, JSON restore)
 *   - CSV column layout (export/import round-trip)
 * Keeping these in one place prevents the three from drifting apart.
 */
import { isCurrencyCode, parseNumber, DEFAULT_CURRENCY, type ParseOptions } from './money';
import { parseDate } from './util';
import type { CollectionName } from './types';

export type FieldSpec =
  | { type: 'string'; required?: boolean; max?: number; label: string }
  | { type: 'text'; max?: number; label: string }
  | { type: 'number'; required?: boolean; nullable?: boolean; min?: number; max?: number; label: string; default?: number }
  | { type: 'date'; required?: boolean; nullable?: boolean; label: string }
  | { type: 'enum'; values: readonly string[]; default: string; label: string }
  | { type: 'bool'; label: string }
  | { type: 'tags'; label: string }
  | { type: 'currency'; label: string }
  | { type: 'ref'; nullable: boolean; label: string }
  | { type: 'reflist'; label: string }
  | { type: 'url'; label: string }
  | { type: 'rating'; label: string }
  | { type: 'object'; fields: Record<string, FieldSpec>; label: string }
  | { type: 'list'; item: Record<string, FieldSpec>; label: string }
  | { type: 'numrecord'; label: string }
  | { type: 'timestamp'; nullable?: boolean; label: string };

export type Schema = Record<string, FieldSpec>;

const rating = (label: string): FieldSpec => ({ type: 'rating', label });

export const SCHEMAS: Record<CollectionName, Schema> = {
  opportunities: {
    title: { type: 'string', required: true, max: 200, label: 'Τίτλος' },
    industry: { type: 'string', max: 120, label: 'Κλάδος' },
    status: { type: 'enum', values: ['idea', 'researching', 'validating', 'pursuing', 'paused', 'rejected', 'launched'], default: 'idea', label: 'Κατάσταση' },
    description: { type: 'text', max: 5000, label: 'Περιγραφή' },
    ratings: {
      type: 'object',
      label: 'Αξιολόγηση',
      fields: {
        demand: rating('Ζήτηση'), competition: rating('Ανταγωνισμός'), capital: rating('Κεφάλαιο'), risk: rating('Κίνδυνος'),
        margin: rating('Περιθώριο'), fit: rating('Ταίριασμα'), scalability: rating('Κλιμάκωση'), speed: rating('Ταχύτητα'),
      },
    },
    capitalRequired: { type: 'number', nullable: true, min: 0, label: 'Απαιτούμενο κεφάλαιο' },
    currency: { type: 'currency', label: 'Νόμισμα' },
    expectedMonthlyRevenue: { type: 'number', nullable: true, min: 0, label: 'Εκτ. μηνιαία έσοδα' },
    expectedMarginPct: { type: 'number', nullable: true, min: -100, max: 100, label: 'Εκτ. περιθώριο %' },
    marketNotes: { type: 'text', max: 5000, label: 'Ζήτηση αγοράς' },
    competitionNotes: { type: 'text', max: 5000, label: 'Ανταγωνισμός' },
    riskNotes: { type: 'text', max: 5000, label: 'Κίνδυνοι' },
    sources: { type: 'text', max: 5000, label: 'Πηγές' },
    tags: { type: 'tags', label: 'Ετικέτες' },
    industryId: { type: 'ref', nullable: true, label: 'Κλάδος (έρευνα)' },
  },
  transactions: {
    date: { type: 'date', required: true, label: 'Ημερομηνία' },
    kind: { type: 'enum', values: ['income', 'expense'], default: 'expense', label: 'Τύπος' },
    amount: { type: 'number', required: true, min: 0, max: 1e12, label: 'Ποσό' },
    currency: { type: 'currency', label: 'Νόμισμα' },
    category: { type: 'string', max: 80, label: 'Κατηγορία' },
    description: { type: 'string', max: 300, label: 'Περιγραφή' },
    contactId: { type: 'ref', nullable: true, label: 'Επαφή' },
    dealId: { type: 'ref', nullable: true, label: 'Συμφωνία' },
    projectId: { type: 'ref', nullable: true, label: 'Έργο' },
  },
  calculations: {
    name: { type: 'string', required: true, max: 120, label: 'Όνομα' },
    kind: { type: 'enum', values: ['profit', 'breakeven', 'roi', 'cashflow', 'pricing', 'scenarios'], default: 'breakeven', label: 'Εργαλείο' },
    inputs: { type: 'numrecord', label: 'Δεδομένα' },
    notes: { type: 'text', max: 2000, label: 'Σημειώσεις' },
  },
  deals: {
    title: { type: 'string', required: true, max: 200, label: 'Τίτλος' },
    status: { type: 'enum', values: ['draft', 'negotiating', 'agreed', 'completed', 'cancelled'], default: 'draft', label: 'Κατάσταση' },
    product: { type: 'string', max: 200, label: 'Προϊόν' },
    quantity: { type: 'number', required: true, min: 0, max: 1e9, label: 'Ποσότητα', default: 1 },
    unit: { type: 'string', max: 20, label: 'Μονάδα' },
    purchasePrice: { type: 'number', required: true, min: 0, max: 1e12, label: 'Τιμή αγοράς / μον.' },
    sellingPrice: { type: 'number', required: true, min: 0, max: 1e12, label: 'Τιμή πώλησης / μον.' },
    currency: { type: 'currency', label: 'Νόμισμα' },
    transportCost: { type: 'number', min: 0, max: 1e12, label: 'Μεταφορικά', default: 0 },
    expenses: { type: 'list', label: 'Πρόσθετα έξοδα', item: { label: { type: 'string', required: true, max: 120, label: 'Περιγραφή' }, amount: { type: 'number', required: true, min: 0, max: 1e12, label: 'Ποσό' } } },
    commissionType: { type: 'enum', values: ['percent', 'fixed'], default: 'percent', label: 'Τύπος προμήθειας' },
    commissionValue: { type: 'number', min: 0, max: 1e12, label: 'Προμήθεια', default: 0 },
    riskLevel: rating('Επίπεδο κινδύνου'),
    risks: { type: 'text', max: 5000, label: 'Κίνδυνοι' },
    negotiationNotes: { type: 'text', max: 10000, label: 'Σημειώσεις διαπραγμάτευσης' },
    supplierId: { type: 'ref', nullable: true, label: 'Προμηθευτής' },
    buyerId: { type: 'ref', nullable: true, label: 'Αγοραστής' },
    expectedCloseDate: { type: 'date', nullable: true, label: 'Εκτ. κλείσιμο' },
    tags: { type: 'tags', label: 'Ετικέτες' },
  },
  contacts: {
    name: { type: 'string', required: true, max: 160, label: 'Όνομα' },
    kind: { type: 'enum', values: ['customer', 'supplier', 'investor', 'partner', 'professional'], default: 'customer', label: 'Κατηγορία' },
    company: { type: 'string', max: 160, label: 'Εταιρεία' },
    role: { type: 'string', max: 120, label: 'Ρόλος' },
    email: { type: 'string', max: 200, label: 'Email' },
    phone: { type: 'string', max: 40, label: 'Τηλέφωνο' },
    country: { type: 'string', max: 80, label: 'Χώρα' },
    city: { type: 'string', max: 80, label: 'Πόλη' },
    website: { type: 'string', max: 300, label: 'Ιστότοπος' },
    tags: { type: 'tags', label: 'Ετικέτες' },
    notes: { type: 'text', max: 10000, label: 'Σημειώσεις' },
  },
  interactions: {
    contactId: { type: 'ref', nullable: false, label: 'Επαφή' },
    date: { type: 'date', required: true, label: 'Ημερομηνία' },
    channel: { type: 'enum', values: ['call', 'email', 'meeting', 'message', 'other'], default: 'call', label: 'Κανάλι' },
    summary: { type: 'text', max: 5000, label: 'Σύνοψη' },
    outcome: { type: 'string', max: 300, label: 'Αποτέλεσμα' },
  },
  followups: {
    contactId: { type: 'ref', nullable: false, label: 'Επαφή' },
    dueDate: { type: 'date', required: true, label: 'Προθεσμία' },
    note: { type: 'string', max: 300, label: 'Ενέργεια' },
    done: { type: 'bool', label: 'Ολοκληρώθηκε' },
    doneAt: { type: 'timestamp', nullable: true, label: 'Ολοκληρώθηκε στις' },
  },
  priorities: {
    title: { type: 'string', required: true, max: 200, label: 'Προτεραιότητα' },
    horizon: { type: 'enum', values: ['today', 'week', 'month'], default: 'week', label: 'Ορίζοντας' },
    notes: { type: 'text', max: 2000, label: 'Σημειώσεις' },
    done: { type: 'bool', label: 'Ολοκληρώθηκε' },
  },
  decisions: {
    title: { type: 'string', required: true, max: 200, label: 'Απόφαση' },
    context: { type: 'text', max: 5000, label: 'Πλαίσιο' },
    options: { type: 'text', max: 5000, label: 'Επιλογές' },
    status: { type: 'enum', values: ['pending', 'decided'], default: 'pending', label: 'Κατάσταση' },
    dueDate: { type: 'date', nullable: true, label: 'Προθεσμία' },
    expected: { type: 'text', max: 5000, label: 'Αναμενόμενο αποτέλεσμα' },
    outcome: { type: 'text', max: 5000, label: 'Τελική απόφαση' },
    decidedAt: { type: 'timestamp', nullable: true, label: 'Αποφασίστηκε' },
    reviewAt: { type: 'date', nullable: true, label: 'Επανεξέταση' },
    review: { type: 'text', max: 5000, label: 'Τι έγινε τελικά' },
    projectId: { type: 'ref', nullable: true, label: 'Έργο' },
    dealId: { type: 'ref', nullable: true, label: 'Συμφωνία' },
  },
  sources: {
    title: { type: 'string', required: true, max: 300, label: 'Τίτλος' },
    kind: { type: 'enum', values: ['website', 'report', 'statistics', 'news', 'interview', 'observation', 'other'], default: 'website', label: 'Είδος' },
    url: { type: 'url', label: 'Σύνδεσμος' },
    publisher: { type: 'string', max: 200, label: 'Εκδότης / φορέας' },
    publishedAt: { type: 'date', nullable: true, label: 'Ημ. δημοσίευσης' },
    accessedAt: { type: 'date', nullable: true, label: 'Ημ. πρόσβασης' },
    reliability: rating('Αξιοπιστία'),
    notes: { type: 'text', max: 5000, label: 'Σημειώσεις' },
  },
  industries: {
    name: { type: 'string', required: true, max: 160, label: 'Κλάδος' },
    status: { type: 'enum', values: ['watching', 'researching', 'active', 'archived'], default: 'researching', label: 'Κατάσταση' },
    summary: { type: 'text', max: 5000, label: 'Σύνοψη' },
    customers: { type: 'text', max: 5000, label: 'Πελάτες & ανάγκες' },
    marketSize: { type: 'text', max: 5000, label: 'Μέγεθος αγοράς' },
    growth: { type: 'text', max: 5000, label: 'Ανάπτυξη' },
    regulation: { type: 'text', max: 5000, label: 'Ρυθμιστικό πλαίσιο' },
    successFactors: { type: 'text', max: 5000, label: 'Κρίσιμοι παράγοντες επιτυχίας' },
    tags: { type: 'tags', label: 'Ετικέτες' },
  },
  competitors: {
    name: { type: 'string', required: true, max: 160, label: 'Επωνυμία' },
    industryId: { type: 'ref', nullable: true, label: 'Κλάδος' },
    website: { type: 'url', label: 'Ιστότοπος' },
    country: { type: 'string', max: 80, label: 'Χώρα' },
    city: { type: 'string', max: 80, label: 'Πόλη' },
    positioning: { type: 'enum', values: ['unknown', 'budget', 'mid', 'premium', 'luxury'], default: 'unknown', label: 'Τοποθέτηση τιμής' },
    channels: { type: 'tags', label: 'Κανάλια' },
    offering: { type: 'text', max: 5000, label: 'Προϊόντα / υπηρεσίες' },
    strengths: { type: 'text', max: 5000, label: 'Δυνατά σημεία' },
    weaknesses: { type: 'text', max: 5000, label: 'Αδύναμα σημεία' },
    threatLevel: rating('Επίπεδο απειλής'),
    prices: {
      type: 'list',
      label: 'Παρατηρήσεις τιμών',
      item: {
        item: { type: 'string', required: true, max: 160, label: 'Προϊόν' },
        price: { type: 'number', required: true, min: 0, max: 1e12, label: 'Τιμή' },
        currency: { type: 'currency', label: 'Νόμισμα' },
        date: { type: 'date', required: true, label: 'Ημερομηνία' },
        vatIncluded: { type: 'bool', label: 'Με ΦΠΑ' },
        sourceId: { type: 'ref', nullable: true, label: 'Πηγή' },
        note: { type: 'string', max: 300, label: 'Σημείωση' },
      },
    },
    opportunityIds: { type: 'reflist', label: 'Ευκαιρίες' },
    notes: { type: 'text', max: 10000, label: 'Σημειώσεις' },
    tags: { type: 'tags', label: 'Ετικέτες' },
  },
  insights: {
    kind: { type: 'enum', values: ['trend', 'insight'], default: 'insight', label: 'Είδος' },
    title: { type: 'string', required: true, max: 240, label: 'Τίτλος' },
    detail: { type: 'text', max: 10000, label: 'Ανάλυση' },
    industryId: { type: 'ref', nullable: true, label: 'Κλάδος' },
    direction: { type: 'enum', values: ['rising', 'stable', 'declining', 'na'], default: 'na', label: 'Κατεύθυνση' },
    confidence: { type: 'enum', values: ['low', 'medium', 'high'], default: 'medium', label: 'Βεβαιότητα' },
    impact: rating('Επίδραση'),
    observedAt: { type: 'date', required: true, label: 'Ημερομηνία' },
    sourceIds: { type: 'reflist', label: 'Πηγές' },
    competitorIds: { type: 'reflist', label: 'Ανταγωνιστές' },
    opportunityIds: { type: 'reflist', label: 'Ευκαιρίες' },
    tags: { type: 'tags', label: 'Ετικέτες' },
  },
  objectives: {
    title: { type: 'string', required: true, max: 200, label: 'Στόχος' },
    description: { type: 'text', max: 5000, label: 'Περιγραφή' },
    status: { type: 'enum', values: ['active', 'achieved', 'dropped'], default: 'active', label: 'Κατάσταση' },
    startDate: { type: 'date', nullable: true, label: 'Έναρξη' },
    targetDate: { type: 'date', nullable: true, label: 'Ορίζοντας' },
    keyResults: {
      type: 'list',
      label: 'Μετρήσιμα αποτελέσματα',
      item: {
        label: { type: 'string', required: true, max: 160, label: 'Μέτρηση' },
        unit: { type: 'string', max: 20, label: 'Μονάδα' },
        start: { type: 'number', required: true, min: -1e12, max: 1e12, label: 'Αφετηρία' },
        target: { type: 'number', required: true, min: -1e12, max: 1e12, label: 'Στόχος' },
        current: { type: 'number', required: true, min: -1e12, max: 1e12, label: 'Τρέχουσα τιμή' },
      },
    },
    tags: { type: 'tags', label: 'Ετικέτες' },
  },
  projects: {
    title: { type: 'string', required: true, max: 200, label: 'Έργο' },
    description: { type: 'text', max: 10000, label: 'Περιγραφή' },
    status: { type: 'enum', values: ['planned', 'active', 'onhold', 'done', 'cancelled'], default: 'planned', label: 'Κατάσταση' },
    priority: { type: 'enum', values: ['high', 'normal', 'low'], default: 'normal', label: 'Προτεραιότητα' },
    objectiveId: { type: 'ref', nullable: true, label: 'Στόχος' },
    opportunityId: { type: 'ref', nullable: true, label: 'Ευκαιρία' },
    startDate: { type: 'date', nullable: true, label: 'Έναρξη' },
    dueDate: { type: 'date', nullable: true, label: 'Προθεσμία' },
    budget: { type: 'number', nullable: true, min: 0, max: 1e12, label: 'Προϋπολογισμός' },
    currency: { type: 'currency', label: 'Νόμισμα' },
    tags: { type: 'tags', label: 'Ετικέτες' },
  },
  milestones: {
    projectId: { type: 'ref', nullable: false, label: 'Έργο' },
    title: { type: 'string', required: true, max: 200, label: 'Ορόσημο' },
    dueDate: { type: 'date', nullable: true, label: 'Ημερομηνία' },
    done: { type: 'bool', label: 'Επιτεύχθηκε' },
    doneAt: { type: 'timestamp', nullable: true, label: 'Επιτεύχθηκε στις' },
    notes: { type: 'text', max: 2000, label: 'Σημειώσεις' },
  },
  tasks: {
    title: { type: 'string', required: true, max: 300, label: 'Εργασία' },
    projectId: { type: 'ref', nullable: true, label: 'Έργο' },
    status: { type: 'enum', values: ['todo', 'doing', 'done'], default: 'todo', label: 'Κατάσταση' },
    priority: { type: 'enum', values: ['high', 'normal', 'low'], default: 'normal', label: 'Προτεραιότητα' },
    dueDate: { type: 'date', nullable: true, label: 'Προθεσμία' },
    notes: { type: 'text', max: 5000, label: 'Σημειώσεις' },
    doneAt: { type: 'timestamp', nullable: true, label: 'Ολοκληρώθηκε στις' },
  },
  reviews: {
    weekStart: { type: 'date', required: true, label: 'Εβδομάδα' },
    rating: rating('Αξιολόγηση εβδομάδας'),
    wins: { type: 'text', max: 5000, label: 'Επιτυχίες' },
    challenges: { type: 'text', max: 5000, label: 'Δυσκολίες' },
    lessons: { type: 'text', max: 5000, label: 'Διδάγματα' },
    nextFocus: { type: 'text', max: 5000, label: 'Εστίαση επόμενης εβδομάδας' },
    facts: { type: 'numrecord', label: 'Στοιχεία εβδομάδας' },
  },
};

/** Accepts '' or an http(s) URL; a bare domain gets https://. Anything else (javascript:, data:, …) is rejected. */
export function normalizeUrl(raw: string): string | null {
  const s = raw.trim();
  if (!s) return '';
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : /^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(s) ? `https://${s}` : null;
  if (!withScheme) return null;
  try {
    const u = new URL(withScheme);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

export interface ValidationResult<T> {
  ok: boolean;
  value: T;
  errors: Record<string, string>;
}

function coerceField(spec: FieldSpec, raw: unknown, path: string, errors: Record<string, string>, opts: ParseOptions = {}): unknown {
  const empty = raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '');
  switch (spec.type) {
    case 'string':
    case 'text': {
      const s = empty ? '' : String(raw).trim();
      if (spec.type === 'string' && spec.required && !s) errors[path] = `Το πεδίο «${spec.label}» είναι υποχρεωτικό.`;
      if (spec.max && s.length > spec.max) errors[path] = `Το πεδίο «${spec.label}» ξεπερνά τους ${spec.max} χαρακτήρες.`;
      return s;
    }
    case 'number': {
      if (empty) {
        if (spec.required) errors[path] = `Το πεδίο «${spec.label}» είναι υποχρεωτικό.`;
        return spec.nullable ? null : (spec.default ?? 0);
      }
      const n = parseNumber(raw, opts);
      if (n === null) {
        errors[path] = `Μη έγκυρος αριθμός στο «${spec.label}».`;
        return spec.nullable ? null : 0;
      }
      if (spec.min !== undefined && n < spec.min) errors[path] = `Το «${spec.label}» πρέπει να είναι ≥ ${spec.min}.`;
      if (spec.max !== undefined && n > spec.max) errors[path] = `Το «${spec.label}» πρέπει να είναι ≤ ${spec.max}.`;
      return n;
    }
    case 'date': {
      if (empty) {
        if (spec.required) errors[path] = `Το πεδίο «${spec.label}» είναι υποχρεωτικό.`;
        return null;
      }
      const d = parseDate(raw);
      if (!d) errors[path] = `Μη έγκυρη ημερομηνία στο «${spec.label}».`;
      return d;
    }
    case 'timestamp': {
      if (empty) return null;
      const t = typeof raw === 'string' ? Date.parse(raw) : NaN;
      if (Number.isNaN(t)) {
        errors[path] = `Μη έγκυρη χρονοσφραγίδα στο «${spec.label}».`;
        return null;
      }
      return new Date(t).toISOString();
    }
    case 'enum': {
      if (empty) return spec.default;
      const s = String(raw).trim();
      if (!spec.values.includes(s)) {
        errors[path] = `Μη έγκυρη τιμή «${s}» στο «${spec.label}».`;
        return spec.default;
      }
      return s;
    }
    case 'bool': {
      if (typeof raw === 'boolean') return raw;
      if (empty) return false;
      const s = String(raw).trim().toLowerCase();
      return ['true', '1', 'yes', 'ναι', 'x', '✓'].includes(s);
    }
    case 'tags': {
      const arr = Array.isArray(raw) ? raw : empty ? [] : String(raw).split(/[;,]/);
      const out = [...new Set(arr.map((t) => String(t).trim()).filter(Boolean))];
      return out.slice(0, 30).map((t) => t.slice(0, 40));
    }
    case 'currency': {
      const s = empty ? DEFAULT_CURRENCY : String(raw).trim().toUpperCase();
      if (!isCurrencyCode(s)) {
        errors[path] = `Μη έγκυρος κωδικός νομίσματος «${s}».`;
        return DEFAULT_CURRENCY;
      }
      return s;
    }
    case 'ref': {
      if (empty) {
        if (!spec.nullable) errors[path] = `Το πεδίο «${spec.label}» είναι υποχρεωτικό.`;
        return null;
      }
      return String(raw).trim();
    }
    case 'reflist': {
      const arr = Array.isArray(raw) ? raw : empty ? [] : String(raw).split(/[;,]/);
      return [...new Set(arr.map((x) => String(x).trim()).filter((x) => x && x.length <= 64))].slice(0, 200);
    }
    case 'url': {
      if (empty) return '';
      const u = normalizeUrl(String(raw));
      if (u === null) {
        errors[path] = `Μη έγκυρος σύνδεσμος στο «${spec.label}» (μόνο http/https).`;
        return '';
      }
      if (u.length > 2000) errors[path] = `Ο σύνδεσμος στο «${spec.label}» είναι πολύ μεγάλος.`;
      return u;
    }
    case 'rating': {
      const n = empty ? 3 : parseNumber(raw, opts);
      if (n === null || !Number.isInteger(n) || n < 1 || n > 5) {
        errors[path] = `Το «${spec.label}» πρέπει να είναι ακέραιος 1–5.`;
        return 3;
      }
      return n;
    }
    case 'object': {
      const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      const out: Record<string, unknown> = {};
      for (const [k, f] of Object.entries(spec.fields)) out[k] = coerceField(f, src[k], `${path}.${k}`, errors, opts);
      return out;
    }
    case 'list': {
      let arr: unknown = raw;
      if (typeof raw === 'string') {
        try {
          arr = raw.trim() ? JSON.parse(raw) : [];
        } catch {
          errors[path] = `Μη έγκυρη λίστα στο «${spec.label}».`;
          arr = [];
        }
      }
      if (!Array.isArray(arr)) return [];
      return arr.slice(0, 200).map((item, i) => {
        const src = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        const out: Record<string, unknown> = {};
        for (const [k, f] of Object.entries(spec.item)) out[k] = coerceField(f, src[k], `${path}.${i}.${k}`, errors, opts);
        return out;
      });
    }
    case 'numrecord': {
      let obj: unknown = raw;
      if (typeof raw === 'string') {
        try {
          obj = JSON.parse(raw);
        } catch {
          obj = {};
        }
      }
      const out: Record<string, number> = {};
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
          const n = parseNumber(v);
          if (n !== null && /^[\w.-]{1,60}$/.test(k)) out[k] = n;
        }
      }
      return out;
    }
  }
}

/** Validates and coerces an untrusted object into a record of `collection` (without base fields). */
export function validate<T = Record<string, unknown>>(collection: CollectionName, raw: unknown, opts: ParseOptions = {}): ValidationResult<T> {
  const schema = SCHEMAS[collection];
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const errors: Record<string, string> = {};
  const value: Record<string, unknown> = {};
  for (const [k, spec] of Object.entries(schema)) value[k] = coerceField(spec, src[k], k, errors, opts);
  return { ok: Object.keys(errors).length === 0, value: value as T, errors };
}

/** Validates base fields of a stored record (for restore). Generates nothing — invalid → rejected. */
export function validBase(raw: unknown): raw is { id: string; createdAt: string; updatedAt: string } {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Record<string, unknown>;
  return (
    typeof r.id === 'string' && r.id.length > 0 && r.id.length <= 64 &&
    typeof r.createdAt === 'string' && !Number.isNaN(Date.parse(r.createdAt)) &&
    typeof r.updatedAt === 'string' && !Number.isNaN(Date.parse(r.updatedAt))
  );
}
