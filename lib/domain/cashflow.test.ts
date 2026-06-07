import { describe, expect, it } from 'vitest';
import { computeCashflowSummary, type CashflowTransaction } from './cashflow';

describe('cashflow domain calculations', () => {
  const transactions: CashflowTransaction[] = [
    {
      bookedAt: '2026-01-02',
      label: 'Salaire',
      category: 'Salaire',
      direction: 'inflow',
      amountCents: 500000,
    },
    {
      bookedAt: '2026-01-05',
      label: 'Loyer',
      category: 'Logement',
      direction: 'outflow',
      amountCents: 150000,
    },
    {
      bookedAt: '2026-01-10',
      label: 'Supermarche',
      category: 'Courses',
      direction: 'outflow',
      amountCents: 20000,
    },
    {
      bookedAt: '2026-02-02',
      label: 'Salaire',
      category: 'Salaire',
      direction: 'inflow',
      amountCents: 500000,
    },
    {
      bookedAt: '2026-02-04',
      label: 'Resto',
      category: 'Restaurants',
      direction: 'outflow',
      amountCents: 8000,
    },
    // Internal transfer - should be ignored
    {
      bookedAt: '2026-02-15',
      label: 'Transfer to Savings',
      category: 'Epargne',
      direction: 'outflow',
      amountCents: 100000,
    },
    {
      bookedAt: '2026-02-15',
      label: 'Transfer from Checking',
      category: 'Epargne',
      direction: 'inflow',
      amountCents: 100000,
    },
    // Passive income
    {
      bookedAt: '2026-02-20',
      label: 'Dividende',
      category: 'Dividendes',
      direction: 'inflow',
      amountCents: 5000,
    },
    {
      bookedAt: '2026-02-21',
      label: 'Intérêts',
      category: 'Intérêts',
      direction: 'inflow',
      amountCents: 2000,
    },
  ];

  it('aggregates monthly values excluding internal transfers', () => {
    const result = computeCashflowSummary(transactions, '2026-02', 2);

    expect(result.monthlySeries).toHaveLength(2);

    // Jan 2026: Income = 5000, Expenses = 1700, Savings = 3300
    const jan = result.monthlySeries[0];
    expect(jan.month).toBe('2026-01');
    expect(jan.incomeCents).toBe(500000);
    expect(jan.expensesCents).toBe(170000);
    expect(jan.savingsCents).toBe(330000);
    expect(jan.savingsRate).toBe(0.66);

    // Feb 2026: Income = 5070 (5000 + 70 passive), Expenses = 80, Savings = 4990
    const feb = result.monthlySeries[1];
    expect(feb.month).toBe('2026-02');
    expect(feb.incomeCents).toBe(507000);
    expect(feb.expensesCents).toBe(8000);
    expect(feb.savingsCents).toBe(499000);
    expect(feb.passiveIncomeCents).toBe(7000);
  });

  it('calculates averages over the period', () => {
    const result = computeCashflowSummary(transactions, '2026-02', 2);

    // Avg Income = (5000 + 5070) / 2 = 5035
    expect(result.averages12m.incomeCents).toBe(503500);
    // Avg Expenses = (1700 + 80) / 2 = 890
    expect(result.averages12m.expensesCents).toBe(89000);
    // Avg Savings = (3300 + 4990) / 2 = 4145
    expect(result.averages12m.savingsCents).toBe(414500);
  });

  it('generates correct sorted category breakdown', () => {
    const result = computeCashflowSummary(transactions, '2026-02', 2);

    // Expense Categories: Logement (1500), Courses (200), Restaurants (80)
    expect(result.expensesBreakdown).toEqual([
      { name: 'Logement', amountCents: 150000, percentage: 150000 / 178000 },
      { name: 'Courses', amountCents: 20000, percentage: 20000 / 178000 },
      { name: 'Restaurants', amountCents: 8000, percentage: 8000 / 178000 },
    ]);

    // Income Categories: Salaire (10000), Dividendes (50), Intérêts (20)
    expect(result.incomesBreakdown).toEqual([
      { name: 'Salaire', amountCents: 1000000, percentage: 1000000 / 1007000 },
      { name: 'Dividendes', amountCents: 5000, percentage: 5000 / 1007000 },
      { name: 'Intérêts', amountCents: 2000, percentage: 2000 / 1007000 },
    ]);
  });

  it('handles empty transaction list gracefully', () => {
    const result = computeCashflowSummary([], '2026-02', 2);
    expect(result.monthlySeries).toHaveLength(2);
    expect(result.averages12m.incomeCents).toBe(0);
    expect(result.expensesBreakdown).toHaveLength(0);
  });
});
