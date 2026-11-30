import type { Opportunity, OpportunityRatings } from '../core/types';

export const CRITERIA: (keyof OpportunityRatings)[] = ['demand', 'competition', 'capital', 'risk', 'margin', 'fit', 'scalability', 'speed'];

/** Default relative weights. Users can change them in Settings; they are normalised at use. */
export const DEFAULT_WEIGHTS: Record<keyof OpportunityRatings, number> = {
  demand: 3,
  competition: 2,
  capital: 2,
  risk: 2,
  margin: 3,
  fit: 2,
  scalability: 1,
  speed: 1,
};

export const DEFAULT_RATINGS: OpportunityRatings = {
  demand: 3, competition: 3, capital: 3, risk: 3, margin: 3, fit: 3, scalability: 3, speed: 3,
};

/**
 * Weighted score on a 0–100 scale.
 *   normalised_i = (rating_i − 1) / 4            (1 → 0, 5 → 1)
 *   score        = 100 × Σ(w_i × normalised_i) / Σ w_i
 * Returns null if all weights are zero.
 */
export function opportunityScore(ratings: OpportunityRatings, weights: Record<keyof OpportunityRatings, number> = DEFAULT_WEIGHTS): number | null {
  let wSum = 0;
  let acc = 0;
  for (const c of CRITERIA) {
    const w = Math.max(0, weights[c] ?? 0);
    const r = Math.min(5, Math.max(1, ratings[c] ?? 3));
    wSum += w;
    acc += w * ((r - 1) / 4);
  }
  if (wSum === 0) return null;
  return Math.round((100 * acc) / wSum * 10) / 10;
}

export type ScoreBand = 'strong' | 'promising' | 'weak';
export function scoreBand(score: number | null): ScoreBand | null {
  if (score === null) return null;
  if (score >= 70) return 'strong';
  if (score >= 45) return 'promising';
  return 'weak';
}

/** Expected annual profit from the user's own estimates (revenue × margin × 12). */
export function opportunityAnnualProfit(o: Pick<Opportunity, 'expectedMonthlyRevenue' | 'expectedMarginPct'>): number | null {
  if (o.expectedMonthlyRevenue === null || o.expectedMarginPct === null) return null;
  return o.expectedMonthlyRevenue * (o.expectedMarginPct / 100) * 12;
}

/** Months to recover the capital from estimated monthly profit. */
export function opportunityPaybackMonths(o: Pick<Opportunity, 'capitalRequired' | 'expectedMonthlyRevenue' | 'expectedMarginPct'>): number | null {
  const annual = opportunityAnnualProfit(o);
  if (annual === null || annual <= 0 || o.capitalRequired === null) return null;
  return o.capitalRequired / (annual / 12);
}
