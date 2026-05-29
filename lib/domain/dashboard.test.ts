import { describe, expect, it } from "vitest";

import { computeAccountBalances, computeDashboardSummary } from "./dashboard";

const accounts = [
  { id: 1, accountType: "checking", openingBalanceCents: 100_00 },
  { id: 2, accountType: "savings", openingBalanceCents: 1_000_00 },
  { id: 3, accountType: "brokerage", openingBalanceCents: 2_000_00 },
  { id: 4, accountType: "loan", openingBalanceCents: -5_000_00 },
];

const transactions = [
  { accountId: 1, bookedAt: "2026-02-02", direction: "inflow", amountCents: 500_00 },
  { accountId: 1, bookedAt: "2026-02-03", direction: "outflow", amountCents: 200_00 },
  { accountId: 2, bookedAt: "2026-02-04", direction: "inflow", amountCents: 300_00 },
  { accountId: 3, bookedAt: "2026-01-15", direction: "inflow", amountCents: 50_00 },
] as const;

describe("dashboard metrics", () => {
  it("computes account balances from signed transaction directions", () => {
    const balances = computeAccountBalances(accounts, transactions);

    expect(balances.get(1)).toBe(400_00);
    expect(balances.get(2)).toBe(1_300_00);
    expect(balances.get(3)).toBe(2_050_00);
    expect(balances.get(4)).toBe(-5_000_00);
  });

  it("computes a dashboard summary for one month", () => {
    const summary = computeDashboardSummary(accounts, transactions, "2026-02");

    expect(summary.netWorthCents).toBe(-1_250_00);
    expect(summary.liquidAssetsCents).toBe(1_700_00);
    expect(summary.investedAssetsCents).toBe(2_050_00);
    expect(summary.debtCents).toBe(5_000_00);
    expect(summary.monthInflowCents).toBe(800_00);
    expect(summary.monthOutflowCents).toBe(200_00);
    expect(summary.monthSavingsCents).toBe(600_00);
    expect(summary.allocation).toEqual([
      { label: "Liquidites", valueCents: 1_700_00, share: expect.closeTo(1700 / 8750) },
      { label: "Investi", valueCents: 2_050_00, share: expect.closeTo(2050 / 8750) },
      { label: "Dette", valueCents: 5_000_00, share: expect.closeTo(5000 / 8750) },
    ]);
  });

  it("computes trailing twelve month cashflow coverage", () => {
    const summary = computeDashboardSummary(accounts, transactions, "2026-02");

    expect(summary.trailingTwelveMonthInflowCents).toBe(850_00);
    expect(summary.trailingTwelveMonthOutflowCents).toBe(200_00);
    expect(summary.trailingTwelveMonthSavingsCents).toBe(650_00);
    expect(summary.trailingTwelveMonthSavingsRate).toBeCloseTo(650 / 850);
    expect(summary.cashflowCoverageMonths).toBe(2);
    expect(summary.latestTransactionDate).toBe("2026-02-04");
  });
});
