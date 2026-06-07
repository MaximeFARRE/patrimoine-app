export type CashflowTransaction = {
  bookedAt: string; // YYYY-MM-DD
  label: string;
  category: string | null;
  direction: 'inflow' | 'outflow';
  amountCents: number;
  isExcludedFromCashflow?: boolean;
};

export type MonthlyCashflow = {
  month: string; // YYYY-MM
  incomeCents: number;
  expensesCents: number;
  savingsCents: number;
  savingsRate: number; // 0 to 1
  passiveIncomeCents: number;
};

export type CategoryBreakdown = {
  name: string;
  amountCents: number;
  percentage: number; // 0 to 1
};

export type CashflowSummary = {
  monthlySeries: MonthlyCashflow[];
  averages12m: {
    incomeCents: number;
    expensesCents: number;
    savingsCents: number;
    savingsRate: number; // 0 to 1
  };
  expensesBreakdown: CategoryBreakdown[];
  incomesBreakdown: CategoryBreakdown[];
  uncategorizedCount: number;
};

export const IGNORED_CATEGORIES = new Set(['Epargne', 'Flux financiers']);
const PASSIVE_INCOME_CATEGORIES = new Set(['Revenus passifs', 'Dividendes', 'Intérêts']);

export function isTransactionExcludedFromCashflow(tx: {
  category?: string | null;
  isExcludedFromCashflow?: boolean;
}): boolean {
  const category = tx.category || 'Non classe';
  return IGNORED_CATEGORIES.has(category) || tx.isExcludedFromCashflow === true;
}

export function computeCashflowSummary(
  transactions: CashflowTransaction[],
  targetMonth: string, // YYYY-MM anchor
  monthsCount: number = 12
): CashflowSummary {
  // Group transactions by month
  const monthlyDataMap = new Map<string, { income: number; expenses: number; passive: number }>();

  // Determine the date range
  const endDate = new Date(`${targetMonth}-01T00:00:00.000Z`);
  const months: string[] = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(endDate);
    d.setUTCMonth(d.getUTCMonth() - i);
    months.push(d.toISOString().slice(0, 7));
  }

  // Initialize map for all months in range
  for (const m of months) {
    monthlyDataMap.set(m, { income: 0, expenses: 0, passive: 0 });
  }

  // Category aggregations for the whole period (usually 12 months)
  const expenseCategories = new Map<string, number>();
  const incomeCategories = new Map<string, number>();
  let uncategorizedCount = 0;

  for (const tx of transactions) {
    const month = tx.bookedAt.slice(0, 7);
    const category = tx.category || 'Non classe';
    const isIgnored = isTransactionExcludedFromCashflow(tx);

    if (category === 'Non classe') {
      uncategorizedCount += 1;
    }

    if (monthlyDataMap.has(month)) {
      const current = monthlyDataMap.get(month)!;
      if (!isIgnored) {
        if (tx.direction === 'inflow') {
          current.income += tx.amountCents;
          if (PASSIVE_INCOME_CATEGORIES.has(category)) {
            current.passive += tx.amountCents;
          }
        } else {
          current.expenses += tx.amountCents;
        }
      }
    }

    // Category breakdown for the entire selected period
    if (month >= months[0] && month <= months[months.length - 1] && !isIgnored) {
      if (tx.direction === 'outflow') {
        const val = expenseCategories.get(category) ?? 0;
        expenseCategories.set(category, val + tx.amountCents);
      } else {
        const val = incomeCategories.get(category) ?? 0;
        incomeCategories.set(category, val + tx.amountCents);
      }
    }
  }

  // Compile monthly series
  const monthlySeries: MonthlyCashflow[] = months.map((m) => {
    const data = monthlyDataMap.get(m)!;
    const savings = data.income - data.expenses;
    const savingsRate = data.income > 0 ? Math.max(savings / data.income, 0) : 0;
    return {
      month: m,
      incomeCents: data.income,
      expensesCents: data.expenses,
      savingsCents: savings,
      savingsRate,
      passiveIncomeCents: data.passive,
    };
  });

  // Calculate 12-month averages (excluding months with zero activity if relevant, or simple averages)
  const activeMonths = monthlySeries.filter((m) => m.incomeCents > 0 || m.expensesCents > 0);
  const averageSource = activeMonths.length > 0 ? activeMonths : monthlySeries;

  const totalIncome = averageSource.reduce((sum, m) => sum + m.incomeCents, 0);
  const totalExpenses = averageSource.reduce((sum, m) => sum + m.expensesCents, 0);
  const totalSavings = totalIncome - totalExpenses;
  const avgSavingsRate = totalIncome > 0 ? Math.max(totalSavings / totalIncome, 0) : 0;

  const avgIncome = Math.round(totalIncome / averageSource.length);
  const avgExpenses = Math.round(totalExpenses / averageSource.length);
  const avgSavings = Math.round(totalSavings / averageSource.length);

  // Compile category breakdowns
  const totalExpenseCents = [...expenseCategories.values()].reduce((sum, val) => sum + val, 0);
  const expensesBreakdown: CategoryBreakdown[] = [...expenseCategories.entries()]
    .map(([name, amountCents]) => ({
      name,
      amountCents,
      percentage: totalExpenseCents > 0 ? amountCents / totalExpenseCents : 0,
    }))
    .sort((a, b) => b.amountCents - a.amountCents);

  const totalIncomeCents = [...incomeCategories.values()].reduce((sum, val) => sum + val, 0);
  const incomesBreakdown: CategoryBreakdown[] = [...incomeCategories.entries()]
    .map(([name, amountCents]) => ({
      name,
      amountCents,
      percentage: totalIncomeCents > 0 ? amountCents / totalIncomeCents : 0,
    }))
    .sort((a, b) => b.amountCents - a.amountCents);

  return {
    monthlySeries,
    averages12m: {
      incomeCents: avgIncome,
      expensesCents: avgExpenses,
      savingsCents: avgSavings,
      savingsRate: avgSavingsRate,
    },
    expensesBreakdown,
    incomesBreakdown,
    uncategorizedCount,
  };
}
