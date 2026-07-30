import { isTransactionExcludedFromCashflow } from './cashflow';

export type InvestmentCapacityTransaction = {
  bookedAt: string;
  direction: 'inflow' | 'outflow';
  amountCents: number;
  category?: string | null;
  isExcludedFromCashflow?: boolean;
};

type CapacityPeriod = {
  incomeCents: number;
  expensesCents: number;
  savingsCents: number;
  savingsRate: number | null;
};

export type InvestmentCapacitySummary = {
  trailingTwelveMonths: CapacityPeriod;
  coveredMonths: number;
  monthsOfExpensesCovered: number | null;
  positiveSavingsMonths: number;
  observedMonths: number;
  trend: {
    incomePercent: number | null;
    expensesPercent: number | null;
    savingsCents: number;
    savingsRatePoints: number | null;
  } | null;
};

type MonthlyCapacity = CapacityPeriod & { isCovered: boolean };

export function computeInvestmentCapacity(
  transactions: ReadonlyArray<InvestmentCapacityTransaction>,
  targetMonth: string,
  liquidAssetsCents: number
): InvestmentCapacitySummary {
  const months = buildMonthKeys(targetMonth, 12);
  const byMonth = new Map<string, MonthlyCapacity>(
    months.map((month) => [
      month,
      {
        incomeCents: 0,
        expensesCents: 0,
        savingsCents: 0,
        savingsRate: null,
        isCovered: false,
      },
    ])
  );

  for (const transaction of transactions) {
    const month = transaction.bookedAt.slice(0, 7);
    const current = byMonth.get(month);
    if (!current || isTransactionExcludedFromCashflow(transaction)) {
      continue;
    }

    current.isCovered = true;
    if (transaction.direction === 'inflow') {
      current.incomeCents += transaction.amountCents;
    } else {
      current.expensesCents += transaction.amountCents;
    }
  }

  const monthly = [...byMonth.values()].map(finalizeMonth);
  const covered = monthly.filter((month) => month.isCovered);
  const trailingTwelveMonths = averagePeriods(covered);
  const recentSix = monthly.slice(-6);
  const previousThree = recentSix.slice(0, 3);
  const currentThree = recentSix.slice(3);
  const trend =
    previousThree.every((month) => month.isCovered) &&
    currentThree.every((month) => month.isCovered)
      ? comparePeriods(averagePeriods(previousThree), averagePeriods(currentThree))
      : null;

  return {
    trailingTwelveMonths,
    coveredMonths: covered.length,
    monthsOfExpensesCovered:
      trailingTwelveMonths.expensesCents > 0
        ? Math.max(0, liquidAssetsCents) / trailingTwelveMonths.expensesCents
        : null,
    positiveSavingsMonths: recentSix.filter((month) => month.isCovered && month.savingsCents > 0)
      .length,
    observedMonths: recentSix.filter((month) => month.isCovered).length,
    trend,
  };
}

function finalizeMonth(month: MonthlyCapacity): MonthlyCapacity {
  const savingsCents = month.incomeCents - month.expensesCents;
  return {
    ...month,
    savingsCents,
    savingsRate: month.incomeCents > 0 ? savingsCents / month.incomeCents : null,
  };
}

function averagePeriods(periods: ReadonlyArray<CapacityPeriod>): CapacityPeriod {
  if (periods.length === 0) {
    return { incomeCents: 0, expensesCents: 0, savingsCents: 0, savingsRate: null };
  }

  const incomeCents = average(periods.map((period) => period.incomeCents));
  const expensesCents = average(periods.map((period) => period.expensesCents));
  const savingsCents = incomeCents - expensesCents;
  return {
    incomeCents,
    expensesCents,
    savingsCents,
    savingsRate: incomeCents > 0 ? savingsCents / incomeCents : null,
  };
}

function comparePeriods(
  previous: CapacityPeriod,
  current: CapacityPeriod
): NonNullable<InvestmentCapacitySummary['trend']> {
  return {
    incomePercent: percentChange(previous.incomeCents, current.incomeCents),
    expensesPercent: percentChange(previous.expensesCents, current.expensesCents),
    savingsCents: current.savingsCents - previous.savingsCents,
    savingsRatePoints:
      previous.savingsRate !== null && current.savingsRate !== null
        ? (current.savingsRate - previous.savingsRate) * 100
        : null,
  };
}

function average(values: number[]): number {
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function percentChange(previous: number, current: number): number | null {
  return previous === 0 ? null : (current - previous) / Math.abs(previous);
}

function buildMonthKeys(targetMonth: string, count: number): string[] {
  const [year, month] = targetMonth.split('-').map(Number);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - count + index, 1));
    return date.toISOString().slice(0, 7);
  });
}
