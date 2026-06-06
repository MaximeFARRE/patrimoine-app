import { describe, expect, it } from 'vitest';
import { getMilestoneProgress } from './milestones';

describe('Milestones Domain Logic', () => {
  it('handles negative net worth as level 0 (Débutant)', () => {
    // Net worth = -2 000 EUR (-200 000 cents)
    const progress = getMilestoneProgress(-200000);
    expect(progress.currentMilestone.level).toBe(0);
    expect(progress.currentMilestone.label).toBe('Débutant');
    expect(progress.nextMilestone?.level).toBe(1);
    expect(progress.centsToNext).toBe(200000);
    // Floor is -1,000,000 cents (-10,000 EUR)
    // progress is (-200k - (-1M)) / (0 - (-1M)) = 800k / 1M = 80%
    expect(progress.progressPct).toBe(80);
  });

  it('handles net worth exactly at 0 (Secours initial)', () => {
    const progress = getMilestoneProgress(0);
    expect(progress.currentMilestone.level).toBe(1);
    expect(progress.currentMilestone.label).toBe('Secours initial');
    expect(progress.nextMilestone?.level).toBe(2);
    expect(progress.centsToNext).toBe(500000); // 5,000 EUR
    expect(progress.progressPct).toBe(0);
  });

  it('calculates mid-level progress correctly', () => {
    // Net worth = 12 500 EUR (1,250,000 cents)
    // Level 2 threshold is 5 000 EUR, Level 3 threshold is 20 000 EUR
    // Range is 15 000 EUR. Progress is 7 500 EUR / 15 000 EUR = 50%
    const progress = getMilestoneProgress(1250000);
    expect(progress.currentMilestone.level).toBe(2);
    expect(progress.nextMilestone?.level).toBe(3);
    expect(progress.progressPct).toBe(50);
    expect(progress.centsToNext).toBe(750000); // 7,500 EUR
  });

  it('handles max level (Rentier) correctly', () => {
    // Net worth = 1 500 000 EUR (150,000,000 cents)
    const progress = getMilestoneProgress(150000000);
    expect(progress.currentMilestone.level).toBe(8);
    expect(progress.currentMilestone.label).toBe('Rentier');
    expect(progress.nextMilestone).toBeNull();
    expect(progress.progressPct).toBe(100);
    expect(progress.centsToNext).toBe(0);
  });
});
