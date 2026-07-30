import { AmortizationRow, getRemainingDebtAtDate } from './credits';

export type AssetClass = 'Liquidités' | 'Bourse' | 'Immobilier' | 'PE' | 'Entreprises' | 'Crypto';

export const BUCKET_NAMES: AssetClass[] = [
  'Liquidités',
  'Bourse',
  'Immobilier',
  'PE',
  'Entreprises',
  'Crypto',
];

export interface ProjectionPreset {
  preset: 'pessimiste' | 'realiste' | 'optimiste';
  returnLiquiditesPct: number;
  returnBoursePct: number;
  returnImmobilierPct: number;
  returnPePct: number;
  returnEntreprisesPct: number;
  volLiquiditesPct: number;
  volBoursePct: number;
  volImmobilierPct: number;
  volPePct: number;
  volEntreprisesPct: number;
  volCryptoPct: number;
  inflationPct: number;
  incomeGrowthPct: number;
  expenseGrowthPct: number;
  fireMultiple: number;
  savingsFactor: number;
}

export const PRESET_DEFAULTS: Record<string, Omit<ProjectionPreset, 'preset'>> = {
  pessimiste: {
    returnLiquiditesPct: 1.5,
    returnBoursePct: 4.0,
    returnImmobilierPct: 2.0,
    returnPePct: 5.0,
    returnEntreprisesPct: 3.0,
    volLiquiditesPct: 2.0,
    volBoursePct: 22.0,
    volImmobilierPct: 8.0,
    volPePct: 28.0,
    volEntreprisesPct: 22.0,
    volCryptoPct: 70.0,
    inflationPct: 3.0,
    incomeGrowthPct: 0.5,
    expenseGrowthPct: 2.0,
    fireMultiple: 27.0,
    savingsFactor: 0.85,
  },
  realiste: {
    returnLiquiditesPct: 2.0,
    returnBoursePct: 7.0,
    returnImmobilierPct: 3.5,
    returnPePct: 10.0,
    returnEntreprisesPct: 5.0,
    volLiquiditesPct: 1.0,
    volBoursePct: 15.0,
    volImmobilierPct: 5.0,
    volPePct: 20.0,
    volEntreprisesPct: 15.0,
    volCryptoPct: 50.0,
    inflationPct: 2.0,
    incomeGrowthPct: 1.0,
    expenseGrowthPct: 1.0,
    fireMultiple: 25.0,
    savingsFactor: 1.0,
  },
  optimiste: {
    returnLiquiditesPct: 3.0,
    returnBoursePct: 9.0,
    returnImmobilierPct: 5.0,
    returnPePct: 15.0,
    returnEntreprisesPct: 8.0,
    volLiquiditesPct: 1.0,
    volBoursePct: 12.0,
    volImmobilierPct: 4.0,
    volPePct: 16.0,
    volEntreprisesPct: 12.0,
    volCryptoPct: 40.0,
    inflationPct: 1.5,
    incomeGrowthPct: 2.0,
    expenseGrowthPct: 0.5,
    fireMultiple: 25.0,
    savingsFactor: 1.15,
  },
};

// Default correlation matrix (Order: Liquidités, Bourse, Immobilier, PE, Entreprises, Crypto)
export const DEFAULT_CORRELATION_MATRIX = [
  [1.0, 0.0, 0.0, 0.0, 0.0, 0.0], // Liquidités
  [0.0, 1.0, 0.0, 0.5, 0.0, 0.0], // Bourse
  [0.0, 0.0, 1.0, 0.0, 0.0, 0.0], // Immobilier
  [0.0, 0.5, 0.0, 1.0, 0.0, 0.0], // PE
  [0.0, 0.0, 0.0, 0.0, 1.0, 0.0], // Entreprises
  [0.0, 0.0, 0.0, 0.0, 0.0, 1.0], // Crypto
];

export interface AssetsBreakdown {
  Liquidites: number; // in Euros
  Bourse: number;
  Immobilier: number;
  PE: number;
  Entreprises: number;
  Crypto: number;
}

export interface ProjectionBase {
  currentNetWorth: number;
  currentCash: number;
  currentEquity: number;
  currentRealEstate: number;
  currentPE: number;
  currentBusiness: number;
  currentCrypto: number;
  currentCredits: number; // absolute positive value of debt
  currentSavingsPerYear: number;
  fireAnnualExpenses: number;
  currentIncomePerYear?: number;
  currentExpensesPerYear?: number;
}

export interface ProjectionConfig {
  horizonYears: number;
  monthlyContribution: number;
  expectedReturns: Record<AssetClass, number>; // decimal (e.g. 0.07)
  expectedVolatilities: Record<AssetClass, number>; // decimal (e.g. 0.15)
  correlationMatrix?: number[][];
  numSimulations: number;
  inflationRate: number; // decimal (e.g. 0.02)
  fireMultiple: number;
  targetGoalAmount?: number; // optional goal amount in Euros
  incomeGrowthRate?: number;
  expenseGrowthRate?: number;
  savingsFactor?: number;
}

export interface DeterministicPoint {
  date: string;
  netWorth: number;
  assets: number;
  debt: number;
}

export interface DeterministicResult {
  series: DeterministicPoint[];
  finalNetWorth: number;
  fireDate?: {
    fireReached: boolean;
    fireYears: number | null;
    fireYearCalendar: number | null;
  };
}

export interface MonteCarloPoint {
  date: string;
  median: number;
  p10: number;
  p90: number;
}

export interface MonteCarloResult {
  series: MonteCarloPoint[];
  finalNetWorthMedian: number;
  successProbability: number;
  medianShortfall: number;
  maxDrawdown: number;
  var95: number;
  cvar95: number;
  fireDate?: {
    fireReached: boolean;
    fireYears: number | null;
    fireYearCalendar: number | null;
  };
  diagnostics: string[];
}

export interface StressedPoint {
  date: string;
  baselineNetWorth: number;
  stressedNetWorth: number;
}

export interface StressScenario {
  name: string;
  description: string;
  assetsStress: Partial<
    Record<AssetClass, { immediateDropPct: number; progressiveDropPct: number }>
  >;
  incomeStress?: { savingsDropPct: number; durationMonths: number };
  stressDurationMonths: number;
}

export interface StressResult {
  scenarioName: string;
  scenarioDescription: string;
  series: StressedPoint[];
  baselineFinalNetWorth: number;
  stressedFinalNetWorth: number;
  deltaFinalNetWorth: number;
  deltaFinalPct: number;
  maxDrawdownPct: number;
  lowestNetWorth: number;
  monthsToRecoverPreShock: number | null;
  monthsToRecoverBaseline: number | null;
}

// Helper: Cholesky decomposition
export function choleskyDecomposition(matrix: number[][]): number[][] {
  const n = matrix.length;
  const L: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = 0;
      for (let k = 0; k < j; k++) {
        sum += L[i][k] * L[j][k];
      }
      if (i === j) {
        L[i][j] = Math.sqrt(Math.max(matrix[i][i] - sum, 0));
      } else {
        L[i][j] = L[j][j] > 0 ? (matrix[i][j] - sum) / L[j][j] : 0;
      }
    }
  }
  return L;
}

// Helper: Box-Muller transform for standard normal random values
export function randomNormal(): number {
  let u = 0,
    v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

// Helper: Percentile calculation
export function calculatePercentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = (sorted.length - 1) * (p / 100);
  const low = Math.floor(idx);
  const high = Math.ceil(idx);
  if (low === high) return sorted[low];
  return sorted[low] + (idx - low) * (sorted[high] - sorted[low]);
}

// Helper: Generate monthly dates starting from today
export function generateMonthlyDates(startMonth: string, count: number): string[] {
  const [yearStr, monthStr] = startMonth.split('-');
  const year = parseInt(yearStr);
  const month = parseInt(monthStr) - 1; // JS date is 0-indexed

  const dates: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(year, month + i, 1));
    dates.push(d.toISOString().slice(0, 7));
  }
  return dates;
}

export function getProjectedMonthlyContribution(
  base: ProjectionBase,
  config: ProjectionConfig,
  monthIndex: number
): number {
  if (
    base.currentIncomePerYear === undefined ||
    base.currentExpensesPerYear === undefined ||
    config.incomeGrowthRate === undefined ||
    config.expenseGrowthRate === undefined
  ) {
    return config.monthlyContribution;
  }

  const observedMonthlySavings = (base.currentIncomePerYear - base.currentExpensesPerYear) / 12;
  const incomeOffset = config.monthlyContribution - observedMonthlySavings;
  const startingMonthlyIncome = base.currentIncomePerYear / 12 + incomeOffset;
  const startingMonthlyExpenses = base.currentExpensesPerYear / 12;
  const years = monthIndex / 12;
  const realIncomeGrowth = (1 + config.incomeGrowthRate) / (1 + config.inflationRate) - 1;
  const realExpenseGrowth = (1 + config.expenseGrowthRate) / (1 + config.inflationRate) - 1;
  const income = startingMonthlyIncome * Math.pow(1 + realIncomeGrowth, years);
  const expenses = startingMonthlyExpenses * Math.pow(1 + realExpenseGrowth, years);
  const savings = income - expenses;

  return savings > 0 ? savings * (config.savingsFactor ?? 1) : savings;
}

/**
 * Runs a deterministic projection by simulating each bucket independently.
 */
export function runDeterministicProjection(
  base: ProjectionBase,
  config: ProjectionConfig,
  startMonth: string,
  debtsSchedule: AmortizationRow[] | null = null
): DeterministicResult {
  const months = config.horizonYears * 12;
  const dates = generateMonthlyDates(startMonth, months + 1);

  // Initial values of buckets
  const currentValues: Record<AssetClass, number> = {
    Liquidités: base.currentCash,
    Bourse: base.currentEquity,
    Immobilier: base.currentRealEstate,
    PE: base.currentPE,
    Entreprises: base.currentBusiness,
    Crypto: base.currentCrypto,
  };

  const totalInitial = BUCKET_NAMES.reduce((sum, b) => sum + currentValues[b], 0);
  const dist = {} as Record<AssetClass, number>;
  for (const b of BUCKET_NAMES) {
    dist[b] = totalInitial > 0 ? currentValues[b] / totalInitial : 0;
  }
  if (totalInitial === 0) {
    dist['Liquidités'] = 1.0;
  }

  const series: DeterministicPoint[] = [];
  const inflationMonthly = Math.pow(1 + config.inflationRate, 1 / 12) - 1;

  // Month 0
  const initialAssets = totalInitial;
  const initialDebt = debtsSchedule
    ? getRemainingDebtAtDate(debtsSchedule, dates[0])
    : base.currentCredits;
  series.push({
    date: dates[0],
    netWorth: initialAssets - initialDebt,
    assets: initialAssets,
    debt: initialDebt,
  });

  for (let t = 1; t <= months; t++) {
    let monthlyAssets = 0;
    const contrib = getProjectedMonthlyContribution(base, config, t);

    for (const b of BUCKET_NAMES) {
      const annualReturn = config.expectedReturns[b] ?? 0;
      const monthlyReturn = Math.pow(1 + annualReturn, 1 / 12) - 1;
      const realRate = (1 + monthlyReturn) / (1 + inflationMonthly) - 1;

      currentValues[b] = Math.max(0, currentValues[b] * (1 + realRate) + contrib * dist[b]);
      monthlyAssets += currentValues[b];
    }

    const currentDebt = debtsSchedule
      ? getRemainingDebtAtDate(debtsSchedule, dates[t])
      : base.currentCredits;

    series.push({
      date: dates[t],
      netWorth: monthlyAssets - currentDebt,
      assets: monthlyAssets,
      debt: currentDebt,
    });
  }

  const finalNetWorth = series[series.length - 1].netWorth;
  const fireTarget = base.fireAnnualExpenses * config.fireMultiple;

  let fireDate: DeterministicResult['fireDate'] = {
    fireReached: false,
    fireYears: null,
    fireYearCalendar: null,
  };
  const currentYear = new Date().getFullYear();
  for (let t = 0; t <= months; t++) {
    if (series[t].netWorth >= fireTarget && fireTarget > 0) {
      const fireYears = t / 12;
      fireDate = {
        fireReached: true,
        fireYears: Math.round(fireYears * 10) / 10,
        fireYearCalendar: currentYear + Math.floor(fireYears),
      };
      break;
    }
  }

  return {
    series,
    finalNetWorth,
    fireDate,
  };
}

/**
 * Runs a stochastic Monte Carlo simulation using multivariate normal correlated returns.
 */
export function runMonteCarloSimulation(
  base: ProjectionBase,
  config: ProjectionConfig,
  startMonth: string,
  debtsSchedule: AmortizationRow[] | null = null
): MonteCarloResult {
  const months = config.horizonYears * 12;
  const nSims = config.numSimulations;
  const dates = generateMonthlyDates(startMonth, months + 1);

  // 1. Prepare statistical variables
  const muMonthly = BUCKET_NAMES.map((b) => (config.expectedReturns[b] ?? 0) / 12.0);
  const sigmaMonthly = BUCKET_NAMES.map(
    (b) => (config.expectedVolatilities[b] ?? 0) / Math.sqrt(12.0)
  );
  const inflationMonthly = config.inflationRate / 12.0;

  const corr = config.correlationMatrix ?? DEFAULT_CORRELATION_MATRIX;

  // Construct monthly covariance matrix
  const cov: number[][] = Array.from({ length: 6 }, () => new Array(6).fill(0));
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 6; j++) {
      cov[i][j] = sigmaMonthly[i] * corr[i][j] * sigmaMonthly[j];
    }
  }

  // Cholesky factor L
  const L = choleskyDecomposition(cov);

  const breakdown = [
    base.currentCash,
    base.currentEquity,
    base.currentRealEstate,
    base.currentPE,
    base.currentBusiness,
    base.currentCrypto,
  ];

  const totalAssetsStart = breakdown.reduce((a, b) => a + b, 0);
  const savingsDist = breakdown.map((val) => (totalAssetsStart > 0 ? val / totalAssetsStart : 0));
  if (totalAssetsStart === 0) {
    savingsDist[0] = 1.0; // 100% Cash fallback
  }

  // Paths matrix: [nSims][months + 1][6]
  const paths: number[][][] = Array.from({ length: nSims }, () =>
    Array.from({ length: months + 1 }, () => new Array(6).fill(0))
  );

  // Initialize paths at Month 0
  for (let s = 0; s < nSims; s++) {
    for (let i = 0; i < 6; i++) {
      paths[s][0][i] = breakdown[i];
    }
  }

  // Loop through simulations and months
  for (let s = 0; s < nSims; s++) {
    for (let t = 1; t <= months; t++) {
      const contribution = getProjectedMonthlyContribution(base, config, t);
      const contribDist = savingsDist.map((pct) => contribution * pct);

      // Generate uncorrelated standard normals Z
      const Z = Array.from({ length: 6 }, () => randomNormal());

      // Apply L to get correlated monthly returns R = mu + L * Z
      const R = new Array(6).fill(0);
      for (let i = 0; i < 6; i++) {
        let randTerm = 0;
        for (let k = 0; k <= i; k++) {
          randTerm += L[i][k] * Z[k];
        }
        R[i] = muMonthly[i] + randTerm;
      }

      // Update assets
      for (let i = 0; i < 6; i++) {
        const rReal = R[i] - inflationMonthly;
        paths[s][t][i] = Math.max(0, paths[s][t - 1][i] * (1 + rReal) + contribDist[i]);
      }
    }
  }

  // Calculate Net Worth for all paths and months
  const netWorthPaths: number[][] = Array.from({ length: nSims }, () =>
    new Array(months + 1).fill(0)
  );
  for (let s = 0; s < nSims; s++) {
    for (let t = 0; t <= months; t++) {
      const assetsSum = paths[s][t].reduce((a, b) => a + b, 0);
      const currentDebt = debtsSchedule
        ? getRemainingDebtAtDate(debtsSchedule, dates[t])
        : base.currentCredits;
      netWorthPaths[s][t] = assetsSum - currentDebt;
    }
  }

  // Compute percentiles for each month
  const series: MonteCarloPoint[] = [];
  for (let t = 0; t <= months; t++) {
    const valuesAtMonth = netWorthPaths.map((path) => path[t]);
    series.push({
      date: dates[t],
      median: calculatePercentile(valuesAtMonth, 50),
      p10: calculatePercentile(valuesAtMonth, 10),
      p90: calculatePercentile(valuesAtMonth, 90),
    });
  }

  const finalValues = netWorthPaths.map((path) => path[months]);
  const finalNetWorthMedian = series[months].median;

  // Target goal evaluation
  let successProbability = 0;
  let medianShortfall = 0;
  if (config.targetGoalAmount && config.targetGoalAmount > 0) {
    const target = config.targetGoalAmount;
    const successes = finalValues.filter((v) => v >= target).length;
    successProbability = successes / nSims;

    const failures = finalValues.filter((v) => v < target);
    if (failures.length > 0) {
      const shortfalls = failures.map((v) => target - v);
      medianShortfall = calculatePercentile(shortfalls, 50);
    }
  }

  // Value at Risk 95% on overall profit/loss
  const initialNetWorth = base.currentNetWorth;
  const losses = finalValues.map((v) => initialNetWorth - v);
  const var95 = Math.max(0, calculatePercentile(losses, 95));

  // Conditional VaR 95% (Expected Shortfall)
  const tailLosses = losses.filter((loss) => loss >= var95);
  const cvar95 =
    tailLosses.length > 0 ? tailLosses.reduce((a, b) => a + b, 0) / tailLosses.length : 0;

  // Max drawdown on P10 series (scénario défavorable)
  const p10Values = series.map((p) => p.p10);
  let runningMax = p10Values[0];
  let maxDrawdown = 0;
  for (const val of p10Values) {
    if (val > runningMax) {
      runningMax = val;
    }
    const dd = runningMax > 0 ? (val - runningMax) / runningMax : 0;
    if (dd < maxDrawdown) {
      maxDrawdown = dd;
    }
  }

  // FIRE Date calculation on median
  const fireTarget = base.fireAnnualExpenses * config.fireMultiple;
  let fireDate: MonteCarloResult['fireDate'] = {
    fireReached: false,
    fireYears: null,
    fireYearCalendar: null,
  };
  const currentYear = new Date().getFullYear();
  for (let t = 0; t <= months; t++) {
    if (series[t].median >= fireTarget && fireTarget > 0) {
      const fireYears = t / 12;
      fireDate = {
        fireReached: true,
        fireYears: Math.round(fireYears * 10) / 10,
        fireYearCalendar: currentYear + Math.floor(fireYears),
      };
      break;
    }
  }

  // Generate diagnostics
  const diagnostics: string[] = [];
  if (config.targetGoalAmount) {
    if (successProbability >= 0.8) {
      diagnostics.push('Objectif hautement réalisable sous les hypothèses retenues.');
    } else if (successProbability < 0.3) {
      diagnostics.push("Attention : probabilité d'atteinte de l'objectif très faible.");
    }
  }
  if (maxDrawdown < -0.3) {
    diagnostics.push('Risque significatif de baisse transitoire du patrimoine (>30%).');
  } else if (maxDrawdown > -0.1) {
    diagnostics.push('Profil de risque mesuré vis-à-vis des drawdowns attendus.');
  }
  if (diagnostics.length === 0) {
    diagnostics.push("La trajectoire patrimoniale simulée ne présente pas d'alerte majeure.");
  }

  return {
    series,
    finalNetWorthMedian,
    successProbability,
    medianShortfall,
    maxDrawdown: Math.abs(maxDrawdown),
    var95,
    cvar95,
    fireDate,
    diagnostics,
  };
}

/**
 * Runs a deterministic projection under a stress test scenario.
 */
export function runStressProjection(
  base: ProjectionBase,
  config: ProjectionConfig,
  scenario: StressScenario,
  startMonth: string,
  debtsSchedule: AmortizationRow[] | null = null
): StressResult {
  const months = config.horizonYears * 12;
  const dates = generateMonthlyDates(startMonth, months + 1);

  // 1. Run baseline deterministic projection
  const baseline = runDeterministicProjection(base, config, startMonth, debtsSchedule);

  // 2. Run stressed deterministic projection
  const currentValues: Record<AssetClass, number> = {
    Liquidités: base.currentCash,
    Bourse: base.currentEquity,
    Immobilier: base.currentRealEstate,
    PE: base.currentPE,
    Entreprises: base.currentBusiness,
    Crypto: base.currentCrypto,
  };

  // Immediate Drop at Month 0
  for (const b of BUCKET_NAMES) {
    const stress = scenario.assetsStress[b];
    if (stress && stress.immediateDropPct > 0) {
      currentValues[b] = currentValues[b] * (1 - stress.immediateDropPct);
    }
  }

  const totalStressedInitial = BUCKET_NAMES.reduce((sum, b) => sum + currentValues[b], 0);
  const dist = {} as Record<AssetClass, number>;
  for (const b of BUCKET_NAMES) {
    dist[b] = totalStressedInitial > 0 ? currentValues[b] / totalStressedInitial : 0;
  }
  if (totalStressedInitial === 0) {
    dist['Liquidités'] = 1.0;
  }

  const stressedSeries: number[] = [];
  const inflationMonthly = Math.pow(1 + config.inflationRate, 1 / 12) - 1;

  // Month 0
  const initialAssets = totalStressedInitial;
  const initialDebt = debtsSchedule
    ? getRemainingDebtAtDate(debtsSchedule, dates[0])
    : base.currentCredits;
  stressedSeries.push(initialAssets - initialDebt);

  for (let t = 1; t <= months; t++) {
    let monthlyAssets = 0;

    // Check contribution stress
    let contrib = getProjectedMonthlyContribution(base, config, t);
    if (contrib > 0 && scenario.incomeStress && t <= scenario.incomeStress.durationMonths) {
      contrib = contrib * (1 - scenario.incomeStress.savingsDropPct);
    }

    for (const b of BUCKET_NAMES) {
      let annualReturn = config.expectedReturns[b] ?? 0;

      // Progressive Drop
      const stress = scenario.assetsStress[b];
      if (stress && stress.progressiveDropPct > 0 && t <= scenario.stressDurationMonths) {
        const dropMonthly = stress.progressiveDropPct / 12.0;
        annualReturn -= dropMonthly * 12.0; // simple correction
      }

      const monthlyReturn = Math.pow(1 + Math.max(-0.99, annualReturn), 1 / 12) - 1;
      const realRate = (1 + monthlyReturn) / (1 + inflationMonthly) - 1;

      currentValues[b] = Math.max(0, currentValues[b] * (1 + realRate) + contrib * dist[b]);
      monthlyAssets += currentValues[b];
    }

    const currentDebt = debtsSchedule
      ? getRemainingDebtAtDate(debtsSchedule, dates[t])
      : base.currentCredits;

    stressedSeries.push(monthlyAssets - currentDebt);
  }

  // Compare results
  const series: StressedPoint[] = dates.map((d, i) => ({
    date: d,
    baselineNetWorth: baseline.series[i].netWorth,
    stressedNetWorth: stressedSeries[i],
  }));

  const baselineFinalNetWorth = baseline.finalNetWorth;
  const stressedFinalNetWorth = stressedSeries[months];
  const deltaFinalNetWorth = stressedFinalNetWorth - baselineFinalNetWorth;
  const deltaFinalPct =
    baselineFinalNetWorth > 0 ? (deltaFinalNetWorth / baselineFinalNetWorth) * 100 : 0;

  // Stressed Max Drawdown (incorporate month 0 shock)
  let runningMax = series[0].baselineNetWorth; // Net worth normal before shock
  let maxDrawdown = 0;
  let lowestNetWorth = stressedSeries[0];

  for (const val of stressedSeries) {
    if (val < lowestNetWorth) {
      lowestNetWorth = val;
    }
    if (val > runningMax) {
      runningMax = val;
    }
    const dd = runningMax > 0 ? (val - runningMax) / runningMax : 0;
    if (dd < maxDrawdown) {
      maxDrawdown = dd;
    }
  }

  // Recovery Pre-Shock
  let monthsToRecoverPreShock: number | null = null;
  const initialNetBeforeShock = baseline.series[0].netWorth;
  const minValIndex = stressedSeries.indexOf(lowestNetWorth);

  for (let t = minValIndex; t <= months; t++) {
    if (stressedSeries[t] >= initialNetBeforeShock) {
      monthsToRecoverPreShock = t;
      break;
    }
  }

  // Recovery Baseline
  let monthsToRecoverBaseline: number | null = null;
  for (let t = minValIndex; t <= months; t++) {
    if (stressedSeries[t] >= baseline.series[t].netWorth) {
      monthsToRecoverBaseline = t;
      break;
    }
  }

  return {
    scenarioName: scenario.name,
    scenarioDescription: scenario.description,
    series,
    baselineFinalNetWorth,
    stressedFinalNetWorth,
    deltaFinalNetWorth,
    deltaFinalPct,
    maxDrawdownPct: Math.abs(maxDrawdown) * 100,
    lowestNetWorth,
    monthsToRecoverPreShock,
    monthsToRecoverBaseline,
  };
}

export const STRESS_SCENARIOS: StressScenario[] = [
  {
    name: 'Krach Actions -20%',
    description: 'Krach boursier immédiat de -20% à court terme sur les actions.',
    assetsStress: {
      Bourse: { immediateDropPct: 0.2, progressiveDropPct: 0.0 },
    },
    stressDurationMonths: 12,
  },
  {
    name: 'Krach Actions -30%',
    description: 'Krach boursier sévère de -30% immédiat sur les actions.',
    assetsStress: {
      Bourse: { immediateDropPct: 0.3, progressiveDropPct: 0.0 },
    },
    stressDurationMonths: 12,
  },
  {
    name: 'Crise Immobilier -15%',
    description: 'Baisse progressive du marché immobilier de -15% étalée sur 2 ans.',
    assetsStress: {
      Immobilier: { immediateDropPct: 0.0, progressiveDropPct: 0.15 },
    },
    stressDurationMonths: 24,
  },
  {
    name: 'Choc Épargne (Chômage)',
    description: "Perte totale (100%) de la capacité d'épargne mensuelle sur une durée de 1 an.",
    assetsStress: {},
    incomeStress: { savingsDropPct: 1.0, durationMonths: 12 },
    stressDurationMonths: 12,
  },
  {
    name: 'Double Choc',
    description:
      "Krach boursier de -30% combiné avec une perte de capacité d'épargne pendant 12 mois.",
    assetsStress: {
      Bourse: { immediateDropPct: 0.3, progressiveDropPct: 0.0 },
    },
    incomeStress: { savingsDropPct: 1.0, durationMonths: 12 },
    stressDurationMonths: 12,
  },
];
