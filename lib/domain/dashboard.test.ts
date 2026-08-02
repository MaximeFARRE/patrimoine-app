import { describe, expect, it } from 'vitest';

import {
  computeAccountBalances,
  computeDashboardSummary,
  computeWealthBreakdown,
  type DashboardTransaction,
} from './dashboard';

const accounts = [
  { id: 1, accountType: 'checking', openingBalanceCents: 100_00 },
  { id: 2, accountType: 'savings', openingBalanceCents: 1_000_00 },
  { id: 3, accountType: 'brokerage', openingBalanceCents: 2_000_00 },
  { id: 4, accountType: 'loan', openingBalanceCents: -5_000_00 },
];

const transactions = [
  { accountId: 1, bookedAt: '2026-02-02', direction: 'inflow', amountCents: 500_00 },
  { accountId: 1, bookedAt: '2026-02-03', direction: 'outflow', amountCents: 200_00 },
  { accountId: 2, bookedAt: '2026-02-04', direction: 'inflow', amountCents: 300_00 },
  { accountId: 3, bookedAt: '2026-01-15', direction: 'inflow', amountCents: 50_00 },
] as const;

describe('dashboard metrics', () => {
  it('computes account balances from signed transaction directions', () => {
    const balances = computeAccountBalances(accounts, transactions);

    expect(balances.get(1)).toBe(400_00);
    expect(balances.get(2)).toBe(1_300_00);
    expect(balances.get(3)).toBe(2_050_00);
    expect(balances.get(4)).toBe(-5_000_00);
  });

  it('uses an explicit current valuation without replaying historical transactions', () => {
    const balances = computeAccountBalances(
      [{ id: 1, accountType: 'savings', openingBalanceCents: 90_00, currentBalanceCents: 82_00 }],
      [{ accountId: 1, bookedAt: '2026-02-02', direction: 'inflow', amountCents: 10_00 }]
    );

    expect(balances.get(1)).toBe(82_00);
  });

  it('computes a dashboard summary for one month', () => {
    const summary = computeDashboardSummary(accounts, transactions, '2026-02');

    expect(summary.netWorthCents).toBe(-1_250_00);
    expect(summary.liquidAssetsCents).toBe(1_700_00);
    expect(summary.investedAssetsCents).toBe(2_050_00);
    expect(summary.debtCents).toBe(5_000_00);
    expect(summary.monthInflowCents).toBe(800_00);
    expect(summary.monthOutflowCents).toBe(200_00);
    expect(summary.monthSavingsCents).toBe(600_00);
    expect(summary.allocation).toEqual([
      { label: 'Liquidites', valueCents: 1_700_00, share: expect.closeTo(1700 / 8750) },
      { label: 'Investi', valueCents: 2_050_00, share: expect.closeTo(2050 / 8750) },
      { label: 'Dette', valueCents: 5_000_00, share: expect.closeTo(5000 / 8750) },
    ]);
  });

  it('computes trailing twelve month cashflow coverage', () => {
    const summary = computeDashboardSummary(accounts, transactions, '2026-02');

    expect(summary.trailingTwelveMonthInflowCents).toBe(850_00);
    expect(summary.trailingTwelveMonthOutflowCents).toBe(200_00);
    expect(summary.trailingTwelveMonthSavingsCents).toBe(650_00);
    expect(summary.trailingTwelveMonthSavingsRate).toBeCloseTo(650 / 850);
    expect(summary.cashflowCoverageMonths).toBe(2);
    expect(summary.latestTransactionDate).toBe('2026-02-04');
  });

  it('excludes ignored categories and explicitly excluded transactions from cashflow metrics', () => {
    const customTransactions: DashboardTransaction[] = [
      // Normal transaction
      {
        accountId: 1,
        bookedAt: '2026-02-01',
        direction: 'inflow',
        amountCents: 1000_00,
        category: 'Salaire',
      },
      // Ignored category: Epargne
      {
        accountId: 1,
        bookedAt: '2026-02-02',
        direction: 'outflow',
        amountCents: 200_00,
        category: 'Epargne',
      },
      // Ignored category: Flux financiers
      {
        accountId: 1,
        bookedAt: '2026-02-03',
        direction: 'inflow',
        amountCents: 500_00,
        category: 'Flux financiers',
      },
      // Explicitly excluded transaction
      {
        accountId: 1,
        bookedAt: '2026-02-04',
        direction: 'outflow',
        amountCents: 100_00,
        category: 'Alimentation',
        isExcludedFromCashflow: true,
      },
      // Normal outflow transaction
      {
        accountId: 1,
        bookedAt: '2026-02-05',
        direction: 'outflow',
        amountCents: 300_00,
        category: 'Alimentation',
      },
    ];

    const summary = computeDashboardSummary(accounts, customTransactions, '2026-02');

    // Net worth and balances should still include everything (ignored or not for cashflow)
    // Checking balance = 100_00 (opening) + 1000_00 - 200_00 + 500_00 - 100_00 - 300_00 = 1000_00 cents
    // Total net worth = 1000 (checking) + 1000 (savings) + 2000 (brokerage) - 5000 (loan) = -1000.
    expect(summary.netWorthCents).toBe(-1000_00);

    // Cashflow metrics must exclude the ignored/excluded items
    // Inflow: only 1000_00 (excluding 500_00 from 'Flux financiers')
    expect(summary.monthInflowCents).toBe(1000_00);
    // Outflow: only 300_00 (excluding 200_00 from 'Epargne' and 100_00 marked excluded)
    expect(summary.monthOutflowCents).toBe(300_00);
    // Savings: 1000_00 - 300_00 = 700_00
    expect(summary.monthSavingsCents).toBe(700_00);

    // Covered months should also only count months that have active (non-excluded) transactions
    expect(summary.cashflowCoverageMonths).toBe(1);
  });

  it('computes a dashboard summary including private assets', () => {
    // 1900_00 cents of private assets
    const summary = computeDashboardSummary(accounts, transactions, '2026-02', 1900_00);

    // netWorthCents should be: original netWorthCents (-1250_00) + 1900_00 = 650_00 cents
    expect(summary.netWorthCents).toBe(650_00);
    // liquidAssetsCents should remain unchanged = 1700_00
    expect(summary.liquidAssetsCents).toBe(1700_00);
    // investedAssetsCents should be: original (2050_00) + 1900_00 = 3950_00
    expect(summary.investedAssetsCents).toBe(3950_00);
    // debtCents should remain unchanged = 5000_00
    expect(summary.debtCents).toBe(5000_00);

    // Allocation shares should be updated:
    // Total allocation = 1700_00 (liquid) + 3950_00 (invested) + 5000_00 (debt) = 10650_00 cents
    expect(summary.allocation).toEqual([
      { label: 'Liquidites', valueCents: 1700_00, share: expect.closeTo(1700 / 10650) },
      { label: 'Investi', valueCents: 3950_00, share: expect.closeTo(3950 / 10650) },
      { label: 'Dette', valueCents: 5000_00, share: expect.closeTo(5000 / 10650) },
    ]);
  });

  it('centralizes wealth class breakdown rules for cross-feature aggregates', () => {
    const breakdown = computeWealthBreakdown(
      [
        {
          accountType: 'checking',
          balanceCents: 1_000_00,
        },
        {
          accountType: 'brokerage',
          balanceCents: 2_000_00,
          cashBalanceCents: null,
          securitiesValuationCents: 3_000_00,
        },
        {
          accountType: 'loan',
          balanceCents: -5_000_00,
        },
      ],
      {
        realEstateCents: 10_000_00,
        privateEquityCents: 2_000_00,
        companyCents: 1_500_00,
      }
    );

    expect(breakdown).toEqual({
      liquidAssetsCents: 3_000_00,
      equityCents: 3_000_00,
      realEstateCents: 10_000_00,
      privateEquityCents: 2_000_00,
      businessCents: 1_500_00,
      cryptoCents: 0,
      investedAssetsCents: 16_500_00,
      debtCents: 5_000_00,
      netWorthCents: 14_500_00,
    });
  });
});
