/**
 * Domain model for BUSINESS OS.
 *
 * Conventions
 * - Every stored record extends BaseEntity (UUID id + ISO timestamps).
 * - Calendar dates are stored as ISO "YYYY-MM-DD" strings (no time-zone drift).
 * - Money is stored in MAJOR units (e.g. 12.5 = €12,50) together with an ISO-4217 currency code.
 *   All arithmetic goes through src/finance and is rounded to cents only at the reporting edge.
 * - Ratings are integers 1..5.
 */

export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export type Rating = 1 | 2 | 3 | 4 | 5;

/* ---------- Opportunity Intelligence ---------- */

export type OpportunityStatus =
  | 'idea'
  | 'researching'
  | 'validating'
  | 'pursuing'
  | 'paused'
  | 'rejected'
  | 'launched';

/** Criteria rated 1..5 where 5 is always the FAVOURABLE end (see docs/FINANCE.md §Scoring). */
export interface OpportunityRatings {
  demand: Rating; // 5 = strong, evidenced demand
  competition: Rating; // 5 = weak / little competition
  capital: Rating; // 5 = very low capital need
  risk: Rating; // 5 = low risk
  margin: Rating; // 5 = high margin potential
  fit: Rating; // 5 = strong fit with skills / network
  scalability: Rating; // 5 = highly scalable
  speed: Rating; // 5 = fast time to first revenue
}

export interface Opportunity extends BaseEntity {
  title: string;
  industry: string;
  status: OpportunityStatus;
  description: string;
  ratings: OpportunityRatings;
  capitalRequired: number | null;
  currency: string;
  expectedMonthlyRevenue: number | null;
  expectedMarginPct: number | null;
  marketNotes: string;
  competitionNotes: string;
  riskNotes: string;
  sources: string;
  tags: string[];
}

/* ---------- Financial Intelligence ---------- */

export type TransactionKind = 'income' | 'expense';

export interface Transaction extends BaseEntity {
  date: string;
  kind: TransactionKind;
  amount: number; // always positive; sign comes from kind
  currency: string;
  category: string;
  description: string;
  contactId: string | null;
  dealId: string | null;
}

export type CalculatorKind = 'profit' | 'breakeven' | 'roi' | 'cashflow' | 'pricing' | 'scenarios';

/** A saved calculator configuration. `inputs` is calculator-specific; see src/finance/calculators.ts. */
export interface SavedCalculation extends BaseEntity {
  name: string;
  kind: CalculatorKind;
  inputs: Record<string, number>;
  notes: string;
}

/* ---------- Deal Intelligence ---------- */

export type DealStatus = 'draft' | 'negotiating' | 'agreed' | 'completed' | 'cancelled';

export interface DealExpense {
  label: string;
  amount: number;
}

export interface Deal extends BaseEntity {
  title: string;
  status: DealStatus;
  product: string;
  quantity: number;
  unit: string;
  purchasePrice: number; // per unit
  sellingPrice: number; // per unit
  currency: string;
  transportCost: number; // total for the deal
  expenses: DealExpense[];
  commissionType: 'percent' | 'fixed';
  commissionValue: number; // % of sale revenue, or a fixed total amount
  riskLevel: Rating; // 1 = low risk, 5 = very high risk (note: opposite of opportunity ratings)
  risks: string;
  negotiationNotes: string;
  supplierId: string | null;
  buyerId: string | null;
  expectedCloseDate: string | null;
  tags: string[];
}

/* ---------- Relationship Management ---------- */

export type ContactKind = 'customer' | 'supplier' | 'investor' | 'partner' | 'professional';

export interface Contact extends BaseEntity {
  name: string;
  kind: ContactKind;
  company: string;
  role: string;
  email: string;
  phone: string;
  country: string;
  city: string;
  website: string;
  tags: string[];
  notes: string;
}

export type InteractionChannel = 'call' | 'email' | 'meeting' | 'message' | 'other';

export interface Interaction extends BaseEntity {
  contactId: string;
  date: string;
  channel: InteractionChannel;
  summary: string;
  outcome: string;
}

export interface FollowUp extends BaseEntity {
  contactId: string;
  dueDate: string;
  note: string;
  done: boolean;
  doneAt: string | null;
}

/* ---------- Command Center ---------- */

export type PriorityHorizon = 'today' | 'week' | 'month';

export interface Priority extends BaseEntity {
  title: string;
  horizon: PriorityHorizon;
  notes: string;
  done: boolean;
}

export type DecisionStatus = 'pending' | 'decided';

export interface Decision extends BaseEntity {
  title: string;
  context: string;
  options: string;
  status: DecisionStatus;
  dueDate: string | null;
  outcome: string;
  decidedAt: string | null;
}

/* ---------- Activity log ---------- */

export type ActivityAction = 'create' | 'update' | 'delete' | 'import' | 'restore';

export interface Activity {
  id: string;
  at: string;
  action: ActivityAction;
  collection: CollectionName | 'system';
  entityId: string | null;
  label: string;
}

/* ---------- Collections registry ---------- */

export interface CollectionMap {
  opportunities: Opportunity;
  transactions: Transaction;
  calculations: SavedCalculation;
  deals: Deal;
  contacts: Contact;
  interactions: Interaction;
  followups: FollowUp;
  priorities: Priority;
  decisions: Decision;
}

export type CollectionName = keyof CollectionMap;

export const COLLECTIONS: CollectionName[] = [
  'opportunities',
  'transactions',
  'calculations',
  'deals',
  'contacts',
  'interactions',
  'followups',
  'priorities',
  'decisions',
];

/* ---------- Settings ---------- */

export type ThemePreference = 'system' | 'light' | 'dark';

export interface Settings {
  baseCurrency: string;
  theme: ThemePreference;
  /** User-entered rates: 1 unit of <code> = rate units of baseCurrency. Never fetched or invented. */
  fxRates: Record<string, number>;
  /** Relative weights for opportunity criteria (any non-negative numbers; normalised at use). */
  scoringWeights: Record<keyof OpportunityRatings, number>;
  lastBackupAt: string | null;
}
