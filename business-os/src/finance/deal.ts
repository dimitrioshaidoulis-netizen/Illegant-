import type { Deal } from '../core/types';

/**
 * Deal profitability. All amounts are in the deal's own currency.
 *
 *   revenue           = sellingPrice × quantity
 *   purchaseCost      = purchasePrice × quantity
 *   commission        = revenue × commission% (percent)  |  commissionValue (fixed)
 *   totalCosts        = purchaseCost + transport + Σ additional expenses + commission
 *   netProfit         = revenue − totalCosts
 *   marginPct         = netProfit / revenue
 *   roiPct            = netProfit / (totalCosts − commission)   — return on the capital actually laid out
 *   profitPerUnit     = netProfit / quantity
 *   breakEvenPrice    = per-unit selling price at which netProfit = 0
 *                       fixed commission:   (purchaseCost + transport + extras + commission) / qty
 *                       percent commission: (purchaseCost + transport + extras) / (qty × (1 − c%))
 */
export interface DealMetrics {
  revenue: number;
  purchaseCost: number;
  transportCost: number;
  extraExpenses: number;
  commission: number;
  totalCosts: number;
  capitalOutlay: number;
  netProfit: number;
  marginPct: number | null;
  roiPct: number | null;
  profitPerUnit: number | null;
  breakEvenSellingPrice: number | null;
}

export type DealCalcInput = Pick<
  Deal,
  'quantity' | 'purchasePrice' | 'sellingPrice' | 'transportCost' | 'expenses' | 'commissionType' | 'commissionValue'
>;

export function dealMetrics(d: DealCalcInput): DealMetrics {
  const qty = d.quantity;
  const revenue = d.sellingPrice * qty;
  const purchaseCost = d.purchasePrice * qty;
  const extras = d.expenses.reduce((s, e) => s + (Number.isFinite(e.amount) ? e.amount : 0), 0);
  const commissionRate = d.commissionType === 'percent' ? d.commissionValue / 100 : 0;
  const commission = d.commissionType === 'percent' ? revenue * commissionRate : d.commissionValue;
  const capitalOutlay = purchaseCost + d.transportCost + extras;
  const totalCosts = capitalOutlay + commission;
  const netProfit = revenue - totalCosts;

  let breakEven: number | null = null;
  if (qty > 0) {
    if (d.commissionType === 'percent') breakEven = commissionRate < 1 ? capitalOutlay / (qty * (1 - commissionRate)) : null;
    else breakEven = (capitalOutlay + commission) / qty;
  }

  return {
    revenue,
    purchaseCost,
    transportCost: d.transportCost,
    extraExpenses: extras,
    commission,
    totalCosts,
    capitalOutlay,
    netProfit,
    marginPct: revenue !== 0 ? netProfit / revenue : null,
    roiPct: capitalOutlay > 0 ? netProfit / capitalOutlay : null,
    profitPerUnit: qty > 0 ? netProfit / qty : null,
    breakEvenSellingPrice: breakEven,
  };
}

/** Plain-language warnings derived from the numbers (never from external data). */
export function dealWarnings(d: DealCalcInput & Pick<Deal, 'riskLevel'>, m: DealMetrics = dealMetrics(d)): string[] {
  const w: string[] = [];
  if (m.netProfit < 0) w.push('Η συμφωνία είναι ζημιογόνος με τα τρέχοντα στοιχεία.');
  else if (m.marginPct !== null && m.marginPct < 0.1) w.push('Περιθώριο κάτω από 10 % — μικρό περιθώριο για απρόβλεπτα κόστη.');
  if (d.sellingPrice > 0 && m.breakEvenSellingPrice !== null && m.breakEvenSellingPrice > d.sellingPrice * 0.95 && m.netProfit >= 0)
    w.push('Η τιμή πώλησης απέχει λιγότερο από 5 % από το νεκρό σημείο.');
  if (d.riskLevel >= 4) w.push('Υψηλός δηλωμένος κίνδυνος — επιβεβαιώστε όρους, πληρωμή και παράδοση.');
  if (d.transportCost === 0 && d.quantity > 0) w.push('Δεν έχει καταχωρηθεί κόστος μεταφοράς.');
  return w;
}
