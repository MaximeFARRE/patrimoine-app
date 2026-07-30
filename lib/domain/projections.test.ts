import { describe, expect, it } from 'vitest';
import { AmortizationRow } from './credits';
import {
  choleskyDecomposition,
  calculatePercentile,
  getProjectedMonthlyContribution,
  randomNormal,
  runDeterministicProjection,
  runMonteCarloSimulation,
  runStressProjection,
  ProjectionBase,
  ProjectionConfig,
  STRESS_SCENARIOS,
} from './projections';

describe('Projections Mathematics', () => {
  it('should calculate correct percentiles', () => {
    const list = [10, 20, 30, 40, 50];
    expect(calculatePercentile(list, 50)).toBe(30);
    expect(calculatePercentile(list, 10)).toBe(14);
    expect(calculatePercentile(list, 90)).toBe(46);
    expect(calculatePercentile(list, 0)).toBe(10);
    expect(calculatePercentile(list, 100)).toBe(50);
  });

  it('should perform Cholesky decomposition correctly', () => {
    // 3x3 positive definite matrix
    const matrix = [
      [4, 12, -16],
      [12, 37, -43],
      [-16, -43, 98],
    ];
    // Expected lower triangular matrix L
    // L = [
    //   [2,  0, 0],
    //   [6,  1, 0],
    //   [-8, 5, 3]
    // ]
    const L = choleskyDecomposition(matrix);
    expect(L[0][0]).toBeCloseTo(2);
    expect(L[1][0]).toBeCloseTo(6);
    expect(L[1][1]).toBeCloseTo(1);
    expect(L[2][0]).toBeCloseTo(-8);
    expect(L[2][1]).toBeCloseTo(5);
    expect(L[2][2]).toBeCloseTo(3);
  });

  it('should generate Box-Muller standard normals with correct properties', () => {
    const samples = Array.from({ length: 1000 }, () => randomNormal());
    const sum = samples.reduce((a, b) => a + b, 0);
    const mean = sum / samples.length;
    // Mean of N(0, 1) should be close to 0
    expect(Math.abs(mean)).toBeLessThan(0.15);

    const variance = samples.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / samples.length;
    // Variance of N(0, 1) should be close to 1
    expect(Math.abs(variance - 1)).toBeLessThan(0.15);
  });
});

describe('Dynamic projection contributions', () => {
  const base: ProjectionBase = {
    currentNetWorth: 10000,
    currentCash: 10000,
    currentEquity: 0,
    currentRealEstate: 0,
    currentPE: 0,
    currentBusiness: 0,
    currentCrypto: 0,
    currentCredits: 0,
    currentSavingsPerYear: 6000,
    fireAnnualExpenses: 30000,
    currentIncomePerYear: 36000,
    currentExpensesPerYear: 30000,
  };
  const config: ProjectionConfig = {
    horizonYears: 1,
    monthlyContribution: 500,
    expectedReturns: {
      Liquidités: 0,
      Bourse: 0,
      Immobilier: 0,
      PE: 0,
      Entreprises: 0,
      Crypto: 0,
    },
    expectedVolatilities: {
      Liquidités: 0,
      Bourse: 0,
      Immobilier: 0,
      PE: 0,
      Entreprises: 0,
      Crypto: 0,
    },
    numSimulations: 10,
    inflationRate: 0.02,
    fireMultiple: 25,
    incomeGrowthRate: 0.02,
    expenseGrowthRate: 0.02,
    savingsFactor: 1,
  };

  it('keeps real savings stable when income and expenses grow with inflation', () => {
    expect(getProjectedMonthlyContribution(base, config, 12)).toBeCloseTo(500);
  });

  it('increases real savings when income grows faster than expenses', () => {
    const contribution = getProjectedMonthlyContribution(
      base,
      { ...config, incomeGrowthRate: 0.05 },
      12
    );

    expect(contribution).toBeGreaterThan(500);
  });

  it('decreases real savings when expenses grow faster than income', () => {
    const contribution = getProjectedMonthlyContribution(
      base,
      { ...config, expenseGrowthRate: 0.05 },
      12
    );

    expect(contribution).toBeLessThan(500);
  });

  it('does not reduce a deficit with the positive savings factor', () => {
    const deficitBase = {
      ...base,
      currentIncomePerYear: 24000,
      currentExpensesPerYear: 30000,
      currentSavingsPerYear: -6000,
    };
    const contribution = getProjectedMonthlyContribution(
      deficitBase,
      { ...config, monthlyContribution: -500, savingsFactor: 0.5 },
      0
    );

    expect(contribution).toBe(-500);
  });

  it('applies the dynamic contribution to the deterministic trajectory', () => {
    const flat = runDeterministicProjection(base, config, '2026-01');
    const growing = runDeterministicProjection(
      base,
      { ...config, incomeGrowthRate: 0.08 },
      '2026-01'
    );

    expect(growing.finalNetWorth).toBeGreaterThan(flat.finalNetWorth);
  });
});

describe('Deterministic & Stochastic Projection Engines', () => {
  const base: ProjectionBase = {
    currentNetWorth: 95000,
    currentCash: 10000,
    currentEquity: 30000,
    currentRealEstate: 55000,
    currentPE: 0,
    currentBusiness: 0,
    currentCrypto: 0,
    currentCredits: 10000, // debt of 10000
    currentSavingsPerYear: 6000,
    fireAnnualExpenses: 12000,
  };

  const config: ProjectionConfig = {
    horizonYears: 5, // 5 years to keep calculations fast
    monthlyContribution: 500, // 500 Euros per month
    expectedReturns: {
      Liquidités: 0.02,
      Bourse: 0.08,
      Immobilier: 0.03,
      PE: 0.1,
      Entreprises: 0.05,
      Crypto: 0.0,
    },
    expectedVolatilities: {
      Liquidités: 0.01,
      Bourse: 0.15,
      Immobilier: 0.05,
      PE: 0.2,
      Entreprises: 0.15,
      Crypto: 0.5,
    },
    numSimulations: 100, // 100 simulations for speed
    inflationRate: 0.02,
    fireMultiple: 25,
    targetGoalAmount: 150000,
  };

  const startMonth = '2026-05';

  it('should run deterministic projection', () => {
    const res = runDeterministicProjection(base, config, startMonth);
    expect(res.series.length).toBe(5 * 12 + 1);
    expect(res.series[0].date).toBe('2026-05');
    expect(res.series[0].netWorth).toBe(85000); // 95000 assets - 10000 credits

    // Net worth should increase over time with 500/month contributions and returns
    expect(res.finalNetWorth).toBeGreaterThan(85000);
    expect(res.series[res.series.length - 1].debt).toBe(10000);
  });

  it('should run Monte Carlo simulation', () => {
    const res = runMonteCarloSimulation(base, config, startMonth);
    expect(res.series.length).toBe(5 * 12 + 1);
    expect(res.finalNetWorthMedian).toBeGreaterThan(85000);
    expect(res.successProbability).toBeLessThanOrEqual(1.0);
    expect(res.successProbability).toBeGreaterThanOrEqual(0.0);
    expect(res.maxDrawdown).toBeGreaterThanOrEqual(0.0);
    expect(res.var95).toBeGreaterThanOrEqual(0.0);
    expect(res.cvar95).toBeGreaterThanOrEqual(0.0);
    expect(res.diagnostics.length).toBeGreaterThan(0);
  });

  it('should run stress projection and compare against baseline', () => {
    const scenario = STRESS_SCENARIOS[0]; // Equity Crash -20%
    const res = runStressProjection(base, config, scenario, startMonth);
    expect(res.series.length).toBe(5 * 12 + 1);

    // Under a stock market crash, the final net worth should be less than the baseline
    expect(res.stressedFinalNetWorth).toBeLessThan(res.baselineFinalNetWorth);
    expect(res.deltaFinalNetWorth).toBeLessThan(0);
    expect(res.deltaFinalPct).toBeLessThan(0);
    expect(res.maxDrawdownPct).toBeGreaterThan(0);
  });

  describe('Projections with dynamic debt schedule', () => {
    const base: ProjectionBase = {
      currentNetWorth: 100000,
      currentCash: 100000,
      currentEquity: 0,
      currentRealEstate: 0,
      currentPE: 0,
      currentBusiness: 0,
      currentCrypto: 0,
      currentCredits: 12000, // 12000 initial debt
      currentSavingsPerYear: 0, // no savings
      fireAnnualExpenses: 12000,
    };

    const config: ProjectionConfig = {
      horizonYears: 1, // 1 year (12 months)
      monthlyContribution: 0, // no contribution
      expectedReturns: {
        Liquidités: 0.0, // 0 return
        Bourse: 0.0,
        Immobilier: 0.0,
        PE: 0.0,
        Entreprises: 0.0,
        Crypto: 0.0,
      },
      expectedVolatilities: {
        Liquidités: 0.0,
        Bourse: 0.0,
        Immobilier: 0.0,
        PE: 0.0,
        Entreprises: 0.0,
        Crypto: 0.0,
      },
      numSimulations: 10,
      inflationRate: 0.0, // no inflation
      fireMultiple: 25,
    };

    // Amortization schedule: 12000 capital, 1000/month CRD decrease
    const schedule: AmortizationRow[] = [];
    for (let i = 0; i < 12; i++) {
      const monthOffset = i;
      const year = 2026 + Math.floor((5 + monthOffset) / 12);
      const month = ((5 + monthOffset) % 12) + 1;
      const dateStr = `${year}-${String(month).padStart(2, '0')}-01`;

      schedule.push({
        dateEcheance: dateStr,
        mensualiteCents: 1000,
        capitalAmortiCents: 1000,
        interetsCents: 0,
        assuranceCents: 0,
        crdCents: Math.max(0, 12000 - (i + 1) * 1000), // in Euros
        annee: year,
        mois: month,
      });
    }

    it('should correctly decrease remaining debt month-over-month in deterministic projection', () => {
      const res = runDeterministicProjection(base, config, '2026-05', schedule);
      expect(res.series.length).toBe(13);
      // Month 0
      expect(res.series[0].debt).toBe(12000);
      expect(res.series[0].netWorth).toBe(88000); // 100000 assets - 12000 debt

      // Month 1
      expect(res.series[1].debt).toBe(11000);
      expect(res.series[1].netWorth).toBe(89000); // 100000 assets - 11000 debt

      // Month 6
      expect(res.series[6].debt).toBe(6000);

      // Month 12
      expect(res.series[12].debt).toBe(0);
      expect(res.series[12].netWorth).toBe(100000); // 100000 assets - 0 debt
    });

    it('should correctly decrease remaining debt in Monte Carlo simulation', () => {
      const res = runMonteCarloSimulation(base, config, '2026-05', schedule);
      expect(res.series.length).toBe(13);
      // Since expected returns, volatilities, and contributions are all 0,
      // P10, median, and P90 should exactly reflect 100000 - remainingDebt.
      expect(res.series[0].median).toBe(88000);
      expect(res.series[1].median).toBe(89000);
      expect(res.series[12].median).toBe(100000);
    });

    it('should correctly decrease remaining debt in stress testing projection', () => {
      const scenario = STRESS_SCENARIOS[0]; // Krach Actions -20%
      const res = runStressProjection(base, config, scenario, '2026-05', schedule);
      expect(res.series.length).toBe(13);
      expect(res.series[0].stressedNetWorth).toBe(88000);
      expect(res.series[12].stressedNetWorth).toBe(100000);
    });
  });
});
