export type InterestTransaction = {
  bookedAt: string;
  label: string;
  category: string | null;
  direction: 'inflow' | 'outflow';
  amountCents: number;
};

const INTEREST_TERMS = [
  'interet',
  'interets',
  'interest',
  'interessi',
  'zinsen',
  'rendement epargne',
];

export function isInterestIncome(transaction: InterestTransaction): boolean {
  if (transaction.direction !== 'inflow') return false;

  const searchable = normalizeText(`${transaction.category ?? ''} ${transaction.label}`);
  return INTEREST_TERMS.some((term) => searchable.includes(term));
}

export function annualizedRealizedYield(
  interestCents: number,
  currentBalanceCents: number,
  observedDays: number
): number | null {
  if (interestCents <= 0 || currentBalanceCents <= 0 || observedDays <= 0) return null;

  return (interestCents / currentBalanceCents) * (365 / observedDays) * 100;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
