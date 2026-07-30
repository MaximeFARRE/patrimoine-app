import { describe, expect, it } from 'vitest';

import {
  computeInvestmentCapacity,
  type InvestmentCapacityTransaction,
} from './investment-capacity';

function transaction(
  month: string,
  direction: 'inflow' | 'outflow',
  euros: number,
  overrides: Partial<InvestmentCapacityTransaction> = {}
): InvestmentCapacityTransaction {
  return {
    bookedAt: `${month}-15`,
    direction,
    amountCents: euros * 100,
    category: direction === 'inflow' ? 'Salaire' : 'Vie courante',
    ...overrides,
  };
}

describe('investment capacity', () => {
  it('computes observed capacity, liquidity coverage, regularity and a complete trend', () => {
    const transactions: InvestmentCapacityTransaction[] = [];
    for (const month of ['2026-01', '2026-02', '2026-03']) {
      transactions.push(transaction(month, 'inflow', 3000));
      transactions.push(transaction(month, 'outflow', 2400));
    }
    for (const month of ['2026-04', '2026-05', '2026-06']) {
      transactions.push(transaction(month, 'inflow', 3300));
      transactions.push(transaction(month, 'outflow', 2500));
    }

    const result = computeInvestmentCapacity(transactions, '2026-06', 10000_00);

    expect(result.trailingTwelveMonths).toEqual({
      incomeCents: 3150_00,
      expensesCents: 2450_00,
      savingsCents: 700_00,
      savingsRate: 700 / 3150,
    });
    expect(result.coveredMonths).toBe(6);
    expect(result.monthsOfExpensesCovered).toBeCloseTo(10000 / 2450);
    expect(result.positiveSavingsMonths).toBe(6);
    expect(result.observedMonths).toBe(6);
    expect(result.trend?.incomePercent).toBeCloseTo(0.1);
    expect(result.trend?.expensesPercent).toBeCloseTo(100 / 2400);
    expect(result.trend?.savingsCents).toBe(200_00);
    expect(result.trend?.savingsRatePoints).toBeCloseTo((800 / 3300) * 100 - 20);
  });

  it('keeps a negative capacity and does not count deficit months as positive', () => {
    const result = computeInvestmentCapacity(
      [transaction('2026-06', 'inflow', 1800), transaction('2026-06', 'outflow', 2200)],
      '2026-06',
      3000_00
    );

    expect(result.trailingTwelveMonths.savingsCents).toBe(-400_00);
    expect(result.trailingTwelveMonths.savingsRate).toBeCloseTo(-400 / 1800);
    expect(result.positiveSavingsMonths).toBe(0);
    expect(result.observedMonths).toBe(1);
    expect(result.trend).toBeNull();
  });

  it('ignores transfers and investment flows excluded from cashflow', () => {
    const result = computeInvestmentCapacity(
      [
        transaction('2026-06', 'inflow', 3000),
        transaction('2026-06', 'outflow', 2000),
        transaction('2026-06', 'outflow', 500, {
          category: 'Flux financiers',
          isExcludedFromCashflow: true,
        }),
        transaction('2026-06', 'inflow', 700, {
          category: 'Epargne',
          isExcludedFromCashflow: true,
        }),
      ],
      '2026-06',
      6000_00
    );

    expect(result.trailingTwelveMonths.incomeCents).toBe(3000_00);
    expect(result.trailingTwelveMonths.expensesCents).toBe(2000_00);
    expect(result.trailingTwelveMonths.savingsCents).toBe(1000_00);
    expect(result.monthsOfExpensesCovered).toBe(3);
  });

  it('does not invent a trend when one of the six comparison months is missing', () => {
    const transactions = ['2026-01', '2026-02', '2026-04', '2026-05', '2026-06'].flatMap(
      (month) => [transaction(month, 'inflow', 3000), transaction(month, 'outflow', 2000)]
    );

    const result = computeInvestmentCapacity(transactions, '2026-06', 5000_00);

    expect(result.coveredMonths).toBe(5);
    expect(result.observedMonths).toBe(5);
    expect(result.trend).toBeNull();
  });

  it('returns no liquidity coverage when no expense is observed', () => {
    const result = computeInvestmentCapacity(
      [transaction('2026-06', 'inflow', 3000)],
      '2026-06',
      5000_00
    );

    expect(result.trailingTwelveMonths.expensesCents).toBe(0);
    expect(result.monthsOfExpensesCovered).toBeNull();
  });
});
