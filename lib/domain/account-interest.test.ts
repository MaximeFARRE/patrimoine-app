import { describe, expect, it } from 'vitest';

import { annualizedRealizedYield, isInterestIncome } from './account-interest';

describe('account interest', () => {
  it('recognizes imported interest credits in French and English', () => {
    expect(
      isInterestIncome({
        bookedAt: '2026-06-01',
        label: 'INTÉRÊTS VERSÉS',
        category: null,
        direction: 'inflow',
        amountCents: 120,
      })
    ).toBe(true);
    expect(
      isInterestIncome({
        bookedAt: '2026-06-01',
        label: 'Savings vault',
        category: 'Interest income',
        direction: 'inflow',
        amountCents: 120,
      })
    ).toBe(true);
  });

  it('does not mistake an interest charge for income', () => {
    expect(
      isInterestIncome({
        bookedAt: '2026-06-01',
        label: 'Intérêts débiteurs',
        category: null,
        direction: 'outflow',
        amountCents: 120,
      })
    ).toBe(false);
  });

  it('annualizes the realized yield over the observation period', () => {
    expect(annualizedRealizedYield(200, 10_000, 182)).toBeCloseTo(4.01, 2);
    expect(annualizedRealizedYield(0, 10_000, 182)).toBeNull();
  });
});
