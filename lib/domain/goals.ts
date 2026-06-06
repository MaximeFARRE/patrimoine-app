export type GoalStatus = 'active' | 'achieved' | 'paused' | 'archived';
export type GoalPriority = 'high' | 'medium' | 'low';

export interface FinancialGoal {
  id: number;
  name: string;
  scopeType: 'family' | 'person';
  scopeId: number | null;
  category: string;
  targetAmountCents: number;
  currentAmountCents: number;
  targetDate: string; // YYYY-MM
  priority: GoalPriority;
  status: GoalStatus;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface GoalProgress {
  remainingCents: number;
  monthsRemaining: number;
  monthlyRequiredCents: number;
  progressPct: number;
  isAchieved: boolean;
  isOverdue: boolean;
  insufficientSavings: boolean;
}

export function parseYearMonth(ymStr: string): { year: number; month: number } {
  const [y, m] = ymStr.split('-');
  const year = parseInt(y, 10);
  const month = parseInt(m, 10);

  if (isNaN(year) || isNaN(month)) {
    throw new Error(`Invalid Date format: ${ymStr}. Expected YYYY-MM.`);
  }

  return { year, month };
}

/**
 * Calculates progress and required savings metrics for a financial goal.
 *
 * @param goal The financial goal to calculate metrics for
 * @param activeMonth The current/active month (YYYY-MM)
 * @param monthlySavingsCents The user's available monthly savings (in cents)
 */
export function calculateGoalProgress(
  goal: FinancialGoal,
  activeMonth: string,
  monthlySavingsCents: number
): GoalProgress {
  const remainingCents = Math.max(0, goal.targetAmountCents - goal.currentAmountCents);
  const isAchieved = remainingCents === 0 || goal.status === 'achieved';

  // Calculate month difference
  const start = parseYearMonth(activeMonth);
  const end = parseYearMonth(goal.targetDate);
  const monthsRemaining = (end.year - start.year) * 12 + (end.month - start.month);

  const isOverdue = monthsRemaining < 0 && !isAchieved;

  let monthlyRequiredCents = 0;
  if (!isAchieved) {
    if (monthsRemaining <= 0) {
      // Goal date is past or current month, need to fill remaining amount now
      monthlyRequiredCents = remainingCents;
    } else {
      monthlyRequiredCents = Math.ceil(remainingCents / monthsRemaining);
    }
  }

  const progressPct =
    goal.targetAmountCents > 0
      ? Math.min(100, Math.max(0, (goal.currentAmountCents / goal.targetAmountCents) * 100))
      : 100;

  const insufficientSavings = !isAchieved && monthlyRequiredCents > monthlySavingsCents;

  return {
    remainingCents,
    monthsRemaining,
    monthlyRequiredCents,
    progressPct,
    isAchieved,
    isOverdue,
    insufficientSavings,
  };
}
