import { describe, expect, it } from 'vitest';
import { calculateGoalProgress, type FinancialGoal } from './goals';

describe('Financial Goals Domain Logic', () => {
  const mockGoal = (overrides: Partial<FinancialGoal> = {}): FinancialGoal => ({
    id: 1,
    name: 'Achat Voiture',
    scopeType: 'person',
    scopeId: 1,
    category: 'Achat',
    targetAmountCents: 1000000, // 10,000 EUR
    currentAmountCents: 200000, // 2,000 EUR
    targetDate: '2027-06',
    priority: 'medium',
    status: 'active',
    ...overrides,
  });

  it('calculates normal goal progress and monthly required amount', () => {
    // 10,000 EUR target, 2,000 EUR current, 8,000 EUR remaining
    // activeMonth is 2026-06, targetDate is 2027-06 => 12 months remaining
    // Required monthly: 8,000 / 12 = 666.67 EUR (66667 cents)
    const goal = mockGoal({ targetDate: '2027-06' });
    const progress = calculateGoalProgress(goal, '2026-06', 100000); // 1,000 EUR savings

    expect(progress.remainingCents).toBe(800000);
    expect(progress.monthsRemaining).toBe(12);
    expect(progress.progressPct).toBe(20);
    expect(progress.isAchieved).toBe(false);
    expect(progress.isOverdue).toBe(false);
    expect(progress.monthlyRequiredCents).toBe(Math.ceil(800000 / 12)); // 66667 cents
    expect(progress.insufficientSavings).toBe(false); // 666.67 < 1,000
  });

  it('flags insufficient savings when monthly required is higher than savings capacity', () => {
    const goal = mockGoal({ targetDate: '2027-06' });
    // Required monthly is 66667 cents. Available savings is 50000 cents (500 EUR).
    const progress = calculateGoalProgress(goal, '2026-06', 50000);

    expect(progress.insufficientSavings).toBe(true);
  });

  it('handles goal already achieved', () => {
    const goal = mockGoal({ currentAmountCents: 1000000 });
    const progress = calculateGoalProgress(goal, '2026-06', 50000);

    expect(progress.remainingCents).toBe(0);
    expect(progress.isAchieved).toBe(true);
    expect(progress.monthlyRequiredCents).toBe(0);
    expect(progress.insufficientSavings).toBe(false);
  });

  it('handles overdue goals (past target date)', () => {
    // targetDate is 2026-05, activeMonth is 2026-06 => -1 month remaining
    const goal = mockGoal({ targetDate: '2026-05' });
    const progress = calculateGoalProgress(goal, '2026-06', 50000);

    expect(progress.monthsRemaining).toBe(-1);
    expect(progress.isOverdue).toBe(true);
    expect(progress.isAchieved).toBe(false);
    // Overdue goals require the entire remaining amount immediately
    expect(progress.monthlyRequiredCents).toBe(800000);
    expect(progress.insufficientSavings).toBe(true);
  });

  it('handles goal target date equal to activeMonth', () => {
    // targetDate is 2026-06, activeMonth is 2026-06 => 0 months remaining
    const goal = mockGoal({ targetDate: '2026-06' });
    const progress = calculateGoalProgress(goal, '2026-06', 50000);

    expect(progress.monthsRemaining).toBe(0);
    expect(progress.isOverdue).toBe(false);
    expect(progress.isAchieved).toBe(false);
    expect(progress.monthlyRequiredCents).toBe(800000);
  });
});
