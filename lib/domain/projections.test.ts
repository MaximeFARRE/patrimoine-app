import { describe, expect, it } from "vitest";
import {
  choleskyDecomposition,
  calculatePercentile,
  randomNormal,
  runDeterministicProjection,
  runMonteCarloSimulation,
  runStressProjection,
  DEFAULT_CORRELATION_MATRIX,
  ProjectionBase,
  ProjectionConfig,
  STRESS_SCENARIOS,
} from "./projections";

describe("Projections Mathematics", () => {
  it("should calculate correct percentiles", () => {
    const list = [10, 20, 30, 40, 50];
    expect(calculatePercentile(list, 50)).toBe(30);
    expect(calculatePercentile(list, 10)).toBe(14);
    expect(calculatePercentile(list, 90)).toBe(46);
    expect(calculatePercentile(list, 0)).toBe(10);
    expect(calculatePercentile(list, 100)).toBe(50);
  });

  it("should perform Cholesky decomposition correctly", () => {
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

  it("should generate Box-Muller standard normals with correct properties", () => {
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

describe("Deterministic & Stochastic Projection Engines", () => {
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
      PE: 0.10,
      Entreprises: 0.05,
      Crypto: 0.0,
    },
    expectedVolatilities: {
      Liquidités: 0.01,
      Bourse: 0.15,
      Immobilier: 0.05,
      PE: 0.20,
      Entreprises: 0.15,
      Crypto: 0.50,
    },
    numSimulations: 100, // 100 simulations for speed
    inflationRate: 0.02,
    fireMultiple: 25,
    targetGoalAmount: 150000,
  };

  const startMonth = "2026-05";

  it("should run deterministic projection", () => {
    const res = runDeterministicProjection(base, config, startMonth);
    expect(res.series.length).toBe(5 * 12 + 1);
    expect(res.series[0].date).toBe("2026-05");
    expect(res.series[0].netWorth).toBe(85000); // 95000 assets - 10000 credits
    
    // Net worth should increase over time with 500/month contributions and returns
    expect(res.finalNetWorth).toBeGreaterThan(85000);
    expect(res.series[res.series.length - 1].debt).toBe(10000);
  });

  it("should run Monte Carlo simulation", () => {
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

  it("should run stress projection and compare against baseline", () => {
    const scenario = STRESS_SCENARIOS[0]; // Equity Crash -20%
    const res = runStressProjection(base, config, scenario, startMonth);
    expect(res.series.length).toBe(5 * 12 + 1);
    
    // Under a stock market crash, the final net worth should be less than the baseline
    expect(res.stressedFinalNetWorth).toBeLessThan(res.baselineFinalNetWorth);
    expect(res.deltaFinalNetWorth).toBeLessThan(0);
    expect(res.deltaFinalPct).toBeLessThan(0);
    expect(res.maxDrawdownPct).toBeGreaterThan(0);
  });
});
