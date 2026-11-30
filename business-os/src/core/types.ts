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
  /** Optional link to a researched industry (Market Intelligence). */
  industryId: string | null;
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
  /** Optional link to a project (Business Execution) — expenses count against its budget. */
  projectId: string | null;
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

/* ---------- Market Intelligence ---------- */

export type SourceKind = 'website' | 'report' | 'statistics' | 'news' | 'interview' | 'observation' | 'other';

/** A research source. Everything in Market Intelligence is meant to trace back to one of these. */
export interface ResearchSource extends BaseEntity {
  title: string;
  kind: SourceKind;
  url: string; // '' or an http(s) URL
  publisher: string;
  publishedAt: string | null;
  accessedAt: string | null;
  reliability: Rating; // 1 = unverified / anecdotal, 5 = official statistics / audited
  notes: string;
}

export type IndustryStatus = 'watching' | 'researching' | 'active' | 'archived';

export interface Industry extends BaseEntity {
  name: string;
  status: IndustryStatus;
  summary: string;
  customers: string; // segments, buyers, needs
  marketSize: string; // free text — the user's figures with their sources
  growth: string;
  regulation: string;
  successFactors: string;
  tags: string[];
}

export type Positioning = 'unknown' | 'budget' | 'mid' | 'premium' | 'luxury';

/** A dated price seen at a competitor. Amount is what was observed, in its own currency. */
export interface PriceObservation {
  item: string;
  price: number;
  currency: string;
  date: string;
  vatIncluded: boolean;
  sourceId: string | null;
  note: string;
}

export interface Competitor extends BaseEntity {
  name: string;
  industryId: string | null;
  website: string;
  country: string;
  city: string;
  positioning: Positioning;
  channels: string[];
  offering: string;
  strengths: string;
  weaknesses: string;
  threatLevel: Rating; // 1 = negligible, 5 = direct, strong threat
  prices: PriceObservation[];
  opportunityIds: string[];
  notes: string;
  tags: string[];
}

export type InsightKind = 'trend' | 'insight';
export type TrendDirection = 'rising' | 'stable' | 'declining' | 'na';
export type Confidence = 'low' | 'medium' | 'high';

/** Market trends and commercial insights share one shape; `kind` separates them. */
export interface MarketInsight extends BaseEntity {
  kind: InsightKind;
  title: string;
  detail: string;
  industryId: string | null;
  direction: TrendDirection;
  confidence: Confidence;
  impact: Rating; // how much it matters to the business, 1..5
  observedAt: string;
  sourceIds: string[];
  competitorIds: string[];
  opportunityIds: string[];
  tags: string[];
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
  /** What you expect to happen if you decide this way — written before the outcome is known. */
  expected: string;
  outcome: string;
  decidedAt: string | null;
  /** When to look back at the decision, and what actually happened / what was learned. */
  reviewAt: string | null;
  review: string;
  projectId: string | null;
  dealId: string | null;
}

/* ---------- Business Execution ---------- */

export interface KeyResult {
  label: string;
  unit: string;
  start: number;
  target: number;
  current: number;
}

export type ObjectiveStatus = 'active' | 'achieved' | 'dropped';

export interface Objective extends BaseEntity {
  title: string;
  description: string;
  status: ObjectiveStatus;
  startDate: string | null;
  targetDate: string | null;
  keyResults: KeyResult[];
  tags: string[];
}

export type ProjectStatus = 'planned' | 'active' | 'onhold' | 'done' | 'cancelled';
export type Priority3 = 'high' | 'normal' | 'low';

export interface Project extends BaseEntity {
  title: string;
  description: string;
  status: ProjectStatus;
  priority: Priority3;
  objectiveId: string | null;
  opportunityId: string | null;
  startDate: string | null;
  dueDate: string | null;
  budget: number | null;
  currency: string;
  tags: string[];
}

export interface Milestone extends BaseEntity {
  projectId: string;
  title: string;
  dueDate: string | null;
  done: boolean;
  doneAt: string | null;
  notes: string;
}

export type TaskStatus = 'todo' | 'doing' | 'done';

export interface Task extends BaseEntity {
  title: string;
  projectId: string | null;
  status: TaskStatus;
  priority: Priority3;
  dueDate: string | null;
  notes: string;
  doneAt: string | null;
}

/** A weekly review. `facts` is a snapshot computed from the data when the review was saved. */
export interface WeeklyReview extends BaseEntity {
  weekStart: string; // Monday, YYYY-MM-DD
  rating: Rating; // how the week went, 1..5
  wins: string;
  challenges: string;
  lessons: string;
  nextFocus: string;
  facts: Record<string, number>;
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
  sources: ResearchSource;
  industries: Industry;
  competitors: Competitor;
  insights: MarketInsight;
  objectives: Objective;
  projects: Project;
  milestones: Milestone;
  tasks: Task;
  reviews: WeeklyReview;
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
  'sources',
  'industries',
  'competitors',
  'insights',
  'objectives',
  'projects',
  'milestones',
  'tasks',
  'reviews',
];

/* ---------- Navigation ---------- */

/** Top-level module routes (order = sidebar order). */
export const MODULE_PATHS = ['/', '/execution', '/opportunities', '/finance', '/deals', '/contacts', '/market'] as const;
export const DEFAULT_MOBILE_TABS = ['/', '/execution', '/finance', '/deals'];

/** Exactly four distinct known module paths; anything else falls back to the defaults. */
export function sanitizeMobileTabs(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_MOBILE_TABS];
  const ok = [...new Set(raw.filter((p): p is string => typeof p === 'string' && (MODULE_PATHS as readonly string[]).includes(p)))];
  return ok.length === 4 ? ok : [...DEFAULT_MOBILE_TABS];
}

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
  /** The four module paths shown in the phone tab bar (the fifth slot is always «Περισσότερα»). */
  mobileTabs: string[];
}
