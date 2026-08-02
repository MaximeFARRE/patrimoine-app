import { describe, expect, it } from 'vitest';

import { computeInvestmentPerformance } from './investment-performance';

describe('investment performance', () => {
  it('computes net gain and annualized return from dated contributions', () => {
    const performance = computeInvestmentPerformance(
      2_055_543,
      [
        { date: '2026-03-26', amountCents: 1_500_000 },
        { date: '2026-05-12', amountCents: 500_000 },
      ],
      '2026-08-02'
    );

    expect(performance).toMatchObject({
      currentValueCents: 2_055_543,
      netContributionsCents: 2_000_000,
      gainCents: 55_543,
      valuationDate: '2026-08-02',
    });
    expect(performance.gainPercent).toBeCloseTo(0.0277715, 7);
    expect(performance.annualizedReturn).toBeCloseTo(0.08897738, 7);
  });

  it('subtracts withdrawals from net contributions', () => {
    const performance = computeInvestmentPerformance(
      950_00,
      [
        { date: '2025-01-01', amountCents: 1_000_00 },
        { date: '2025-06-01', amountCents: -100_00 },
      ],
      '2026-01-01'
    );

    expect(performance.netContributionsCents).toBe(900_00);
    expect(performance.gainCents).toBe(50_00);
  });
});
