export interface Milestone {
  level: number;
  label: string;
  thresholdCents: number;
}

export interface MilestoneProgress {
  currentMilestone: Milestone;
  nextMilestone: Milestone | null;
  progressPct: number;
  centsToNext: number;
}

export const MILESTONES: Milestone[] = [
  { level: 0, label: 'Débutant', thresholdCents: -Infinity },
  { level: 1, label: 'Secours initial', thresholdCents: 0 },
  { level: 2, label: 'Épargne établie', thresholdCents: 500000 }, // 5 000 €
  { level: 3, label: 'Capital de croissance', thresholdCents: 2000000 }, // 20 000 €
  { level: 4, label: 'Indépendance naissante', thresholdCents: 5000000 }, // 50 050 €
  { level: 5, label: 'Confort financier', thresholdCents: 10000000 }, // 100 000 €
  { level: 6, label: 'Patrimoine consolidé', thresholdCents: 25000000 }, // 250 000 €
  { level: 7, label: 'Liberté financière', thresholdCents: 50000000 }, // 500 000 €
  { level: 8, label: 'Rentier', thresholdCents: 100000000 }, // 1 000 000 €
];

/**
 * Calculates the current milestone level and progress towards the next milestone.
 *
 * @param netWorthCents The current net worth in cents
 */
export function getMilestoneProgress(netWorthCents: number): MilestoneProgress {
  // Find the highest milestone whose threshold is <= netWorthCents
  let currentIndex = 0;
  for (let i = 0; i < MILESTONES.length; i++) {
    if (netWorthCents >= MILESTONES[i].thresholdCents) {
      currentIndex = i;
    }
  }

  const currentMilestone = MILESTONES[currentIndex];
  const nextMilestone = currentIndex < MILESTONES.length - 1 ? MILESTONES[currentIndex + 1] : null;

  if (!nextMilestone) {
    // Already at maximum level
    return {
      currentMilestone,
      nextMilestone: null,
      progressPct: 100,
      centsToNext: 0,
    };
  }

  // Calculate progress within current level
  // Lower bound for calculations (handling -Infinity)
  const levelMin =
    currentMilestone.thresholdCents === -Infinity ? -1000000 : currentMilestone.thresholdCents; // -10,000 EUR floor
  const levelMax = nextMilestone.thresholdCents;

  const centsToNext = Math.max(0, levelMax - netWorthCents);
  const totalRange = levelMax - levelMin;
  const currentDiff = netWorthCents - levelMin;

  const progressPct =
    totalRange > 0 ? Math.min(100, Math.max(0, (currentDiff / totalRange) * 100)) : 100;

  return {
    currentMilestone,
    nextMilestone,
    progressPct,
    centsToNext,
  };
}
