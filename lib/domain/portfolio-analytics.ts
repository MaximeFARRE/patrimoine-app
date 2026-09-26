import {
  computePortfolioPositions,
  getFxRate,
  type Asset,
  type Price,
  type FxRate,
  type PortfolioTransaction,
  type AssetSplit,
} from './portfolio';
import { getDayDifference, getTransactionCashFlowCents } from './portfolio-performance-flows';

export interface MonthlyValuation {
  date: string;
  valuationCents: number | null;
  netCashFlowCents: number;
  dividendsCents: number;
  returnPercent: number | null;
  benchmarkReturnPercent: number | null;
  portfolioIndex: number | null; // Base 100
  benchmarkIndex: number | null; // Base 100
}

export interface PortfolioAnalytics {
  hasHistory: boolean;
  benchmarkSymbol: string | null;
  benchmarkName: string | null;
  perfFromOrigin: number | null;
  perf12Months: number | null;
  annualizedVolatility: number | null;
  maxDrawdown: number | null;
  sharpeRatio: number | null;
  benchmarkPerfFromOrigin: number | null;
  benchmarkPerf12Months: number | null;
  cashFlowPortfolioValueCents: number | null;
  cashFlowBenchmarkValueCents: number | null;
  cashFlowDifferenceCents: number | null;
  cashFlowDifferencePercent: number | null;
  monthlyValuations: MonthlyValuation[];
}

/**
 * Generates valuation dates from portfolio inception through month ends.
 */
export function getMonthlyDates(firstTxDate: string, currentDate: string): string[] {
  const dates: string[] = [];
  const start = new Date(firstTxDate);
  const end = new Date(currentDate);

  const formatDate = (d: Date) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  dates.push(formatDate(start));

  let current = new Date(start.getFullYear(), start.getMonth() + 1, 0); // Last day of firstTxDate's month
  const endYear = end.getFullYear();
  const endMonth = end.getMonth();

  while (
    current.getFullYear() < endYear ||
    (current.getFullYear() === endYear && current.getMonth() < endMonth)
  ) {
    const currentMonthEnd = formatDate(current);
    if (currentMonthEnd > dates[dates.length - 1]) dates.push(currentMonthEnd);
    // Move to last day of next month
    current = new Date(current.getFullYear(), current.getMonth() + 2, 0);
  }

  // Add the current date if it is after the last date and not duplicate
  const lastAdded = dates[dates.length - 1];
  const currentDateStr = formatDate(end);
  if (currentDateStr > lastAdded) {
    dates.push(currentDateStr);
  }

  return dates;
}

/**
 * Computes portfolio valuation at a specific date.
 */
export function computePortfolioValueAtDate(
  date: string,
  transactions: PortfolioTransaction[],
  assets: Asset[],
  prices: Price[],
  fxRates: FxRate[],
  targetCurrency: string = 'EUR',
  splits: AssetSplit[] = []
): { valuationCents: number | null; isCalculable: boolean } {
  const filteredTxs = transactions.filter((tx) => tx.bookedAt <= date);
  const filteredPrices = prices.filter((p) => p.date <= date);
  const filteredSplits = splits.filter((split) => split.date <= date);

  const summary = computePortfolioPositions(
    filteredTxs,
    assets,
    filteredPrices,
    fxRates,
    targetCurrency,
    [],
    filteredSplits
  );

  const activePositions = summary.positions.filter((p) => p.quantity > 0);
  const hasIncalculable = activePositions.some((p) => !p.isValuationCalculable);

  if (hasIncalculable) {
    return { valuationCents: null, isCalculable: false };
  }

  return { valuationCents: summary.totalValuationCents, isCalculable: true };
}

/**
 * Computes cash flows and dividends for a portfolio over a month interval.
 */
export function computeMonthlyFlows(
  startDate: string,
  endDate: string,
  transactions: PortfolioTransaction[],
  assets: Asset[],
  fxRates: FxRate[],
  targetCurrency: string = 'EUR'
): { netCashFlowCents: number; weightedCashFlowCents: number; dividendsCents: number } {
  const assetMap = new Map(assets.map((a) => [a.id, a]));
  let netCashFlowCents = 0;
  let weightedCashFlowCents = 0;
  let dividendsCents = 0;
  const periodDays = Math.max(1, getDayDifference(startDate, endDate));

  const txs = transactions.filter((tx) => tx.bookedAt > startDate && tx.bookedAt <= endDate);

  for (const tx of txs) {
    if (tx.assetId === null || tx.transactionType === null) continue;
    if (tx.label.startsWith('Ajustement quantité Trade Republic -')) continue;
    if (tx.category === 'Frais de gestion assurance-vie') continue;
    const asset = assetMap.get(tx.assetId);
    if (!asset) continue;

    if (tx.transactionType === 'DIVIDENDE') {
      dividendsCents += tx.amountCents;
      continue;
    }

    const cashFlowCents = getTransactionCashFlowCents(tx, asset, fxRates, targetCurrency);
    if (cashFlowCents === null) continue;
    const remainingDays = getDayDifference(tx.bookedAt, endDate);
    netCashFlowCents += cashFlowCents;
    weightedCashFlowCents += cashFlowCents * (remainingDays / periodDays);
  }

  return { netCashFlowCents, weightedCashFlowCents, dividendsCents };
}

function computeCashFlowComparison(
  currentDate: string,
  transactions: PortfolioTransaction[],
  assets: Asset[],
  prices: Price[],
  fxRates: FxRate[],
  benchmark: Asset | null,
  targetCurrency: string,
  splits: AssetSplit[]
): Pick<
  PortfolioAnalytics,
  | 'cashFlowPortfolioValueCents'
  | 'cashFlowBenchmarkValueCents'
  | 'cashFlowDifferenceCents'
  | 'cashFlowDifferencePercent'
> {
  const empty = {
    cashFlowPortfolioValueCents: null,
    cashFlowBenchmarkValueCents: null,
    cashFlowDifferenceCents: null,
    cashFlowDifferencePercent: null,
  };
  if (!benchmark) return empty;

  const assetMap = new Map(assets.map((asset) => [asset.id, asset]));
  let benchmarkUnits = 0;
  let dividendsCents = 0;
  for (const transaction of [...transactions].sort((a, b) =>
    a.bookedAt.localeCompare(b.bookedAt)
  )) {
    if (transaction.bookedAt > currentDate || transaction.assetId === null) continue;
    if (transaction.transactionType === 'DIVIDENDE') {
      dividendsCents += transaction.amountCents;
      continue;
    }
    const cashFlowCents = getTransactionCashFlowCents(
      transaction,
      assetMap.get(transaction.assetId),
      fxRates,
      targetCurrency
    );
    if (cashFlowCents === null) return empty;
    if (cashFlowCents === 0) continue;
    const benchmarkValue = computeBenchmarkValueAtDate(
      transaction.bookedAt,
      benchmark,
      prices,
      fxRates,
      targetCurrency
    );
    if (benchmarkValue === null || benchmarkValue <= 0) return empty;
    benchmarkUnits += cashFlowCents / benchmarkValue;
  }

  const portfolioValue = computePortfolioValueAtDate(
    currentDate,
    transactions,
    assets,
    prices,
    fxRates,
    targetCurrency,
    splits
  );
  const benchmarkValue = computeBenchmarkValueAtDate(
    currentDate,
    benchmark,
    prices,
    fxRates,
    targetCurrency
  );
  if (
    !portfolioValue.isCalculable ||
    portfolioValue.valuationCents === null ||
    benchmarkValue === null
  ) {
    return empty;
  }

  const cashFlowPortfolioValueCents = portfolioValue.valuationCents + dividendsCents;
  const cashFlowBenchmarkValueCents = Math.round(benchmarkUnits * benchmarkValue);
  const cashFlowDifferenceCents = cashFlowPortfolioValueCents - cashFlowBenchmarkValueCents;
  const cashFlowDifferencePercent =
    cashFlowBenchmarkValueCents > 0 ? cashFlowDifferenceCents / cashFlowBenchmarkValueCents : null;
  return {
    cashFlowPortfolioValueCents,
    cashFlowBenchmarkValueCents,
    cashFlowDifferenceCents,
    cashFlowDifferencePercent,
  };
}

/**
 * Finds a suitable benchmark asset.
 */
export function findBenchmarkAsset(assets: Asset[]): Asset | null {
  const dedicatedBenchmark = assets.find((a) => a.symbol === 'MSCI_WORLD');
  if (dedicatedBenchmark) return dedicatedBenchmark;

  const historicalAmundiWorld = assets.find((a) => a.symbol.toUpperCase() === 'FR0010315770');
  if (historicalAmundiWorld) return historicalAmundiWorld;

  const cw8 = assets.find((a) => a.symbol.toUpperCase() === 'CW8');
  if (cw8) return cw8;

  const wpea = assets.find(
    (a) => a.symbol.toUpperCase() === 'FR001400U5Q4' || a.symbol.toUpperCase() === 'WPEA'
  );
  if (wpea) return wpea;

  const iwda = assets.find((a) => a.symbol.toUpperCase() === 'IWDA');
  if (iwda) return iwda;

  return assets.find((a) => a.name.toLocaleUpperCase('fr-FR').includes('MSCI WORLD')) ?? null;
}

/**
 * Computes benchmark price/value in target currency at a specific date.
 */
export function computeBenchmarkValueAtDate(
  date: string,
  benchmark: Asset,
  prices: Price[],
  fxRates: FxRate[],
  targetCurrency: string = 'EUR'
): number | null {
  const assetPrices = prices.filter((p) => p.assetId === benchmark.id && p.date <= date);
  if (assetPrices.length === 0) return null;

  // Find closest price on or before date
  const sortedPrices = [...assetPrices].sort((a, b) => b.date.localeCompare(a.date));
  const latestPrice = sortedPrices[0].priceCents;

  const rate = getFxRate(fxRates, benchmark.currency, targetCurrency, date);
  if (rate === null) return null;
  return Math.round(latestPrice * rate);
}

/**
 * Main function to compute performance analytics.
 */
export function computePortfolioAnalytics(
  transactions: PortfolioTransaction[],
  assets: Asset[],
  prices: Price[],
  fxRates: FxRate[],
  targetCurrency: string = 'EUR',
  currentDateStr?: string,
  splits: AssetSplit[] = []
): PortfolioAnalytics {
  const filteredTxs = transactions.filter(
    (tx) => tx.assetId !== null && tx.transactionType !== null
  );

  if (filteredTxs.length === 0) {
    return {
      hasHistory: false,
      benchmarkSymbol: null,
      benchmarkName: null,
      perfFromOrigin: null,
      perf12Months: null,
      annualizedVolatility: null,
      maxDrawdown: null,
      sharpeRatio: null,
      benchmarkPerfFromOrigin: null,
      benchmarkPerf12Months: null,
      cashFlowPortfolioValueCents: null,
      cashFlowBenchmarkValueCents: null,
      cashFlowDifferenceCents: null,
      cashFlowDifferencePercent: null,
      monthlyValuations: [],
    };
  }

  const sortedTxs = [...filteredTxs].sort((a, b) => a.bookedAt.localeCompare(b.bookedAt));
  const inceptionDate = sortedTxs[0].bookedAt;
  const today = currentDateStr || new Date().toISOString().slice(0, 10);

  const dates = getMonthlyDates(inceptionDate, today);

  const benchmark = findBenchmarkAsset(assets);

  // 1. Calculate monthly valuations, flows, returns, indexes
  const monthlyValuations: MonthlyValuation[] = [];

  // Initial step (D0)
  const d0 = dates[0];
  const d0Val = computePortfolioValueAtDate(
    d0,
    transactions,
    assets,
    prices,
    fxRates,
    targetCurrency,
    splits
  );
  const d0BenchmarkValue = benchmark
    ? computeBenchmarkValueAtDate(d0, benchmark, prices, fxRates, targetCurrency)
    : null;

  monthlyValuations.push({
    date: d0,
    valuationCents: d0Val.isCalculable ? d0Val.valuationCents : null,
    netCashFlowCents: 0,
    dividendsCents: 0,
    returnPercent: 0,
    benchmarkReturnPercent: d0BenchmarkValue !== null ? 0 : null,
    portfolioIndex: 100,
    benchmarkIndex: d0BenchmarkValue !== null ? 100 : null,
  });

  for (let j = 1; j < dates.length; j++) {
    const dPrev = dates[j - 1];
    const dCurr = dates[j];

    const vPrev = monthlyValuations[j - 1].valuationCents;
    const vCurrVal = computePortfolioValueAtDate(
      dCurr,
      transactions,
      assets,
      prices,
      fxRates,
      targetCurrency,
      splits
    );
    const vCurr = vCurrVal.isCalculable ? vCurrVal.valuationCents : null;

    const { netCashFlowCents, weightedCashFlowCents, dividendsCents } = computeMonthlyFlows(
      dPrev,
      dCurr,
      transactions,
      assets,
      fxRates,
      targetCurrency
    );

    // Portfolio return calculation
    let returnPercent: number | null = null;
    if (vPrev !== null && vCurr !== null) {
      if (vPrev > 0) {
        const modifiedDietzDenominator = vPrev + weightedCashFlowCents;
        if (modifiedDietzDenominator > 0) {
          returnPercent =
            (vCurr - vPrev - netCashFlowCents + dividendsCents) / modifiedDietzDenominator;
        }
      } else if (vPrev === 0) {
        if (netCashFlowCents > 0) {
          returnPercent = (vCurr - netCashFlowCents + dividendsCents) / netCashFlowCents;
        } else {
          returnPercent = 0;
        }
      }
    }

    // Benchmark return calculation
    let benchmarkReturnPercent: number | null = null;
    let bCurr: number | null = null;
    if (benchmark) {
      const bPrev = computeBenchmarkValueAtDate(dPrev, benchmark, prices, fxRates, targetCurrency);
      bCurr = computeBenchmarkValueAtDate(dCurr, benchmark, prices, fxRates, targetCurrency);
      if (bPrev !== null && bCurr !== null && bPrev > 0) {
        benchmarkReturnPercent = (bCurr - bPrev) / bPrev;
      }
    }

    // Portfolio base 100 Index
    let portfolioIndex: number | null = null;
    const prevPortIndex = monthlyValuations[j - 1].portfolioIndex;
    if (prevPortIndex !== null && returnPercent !== null) {
      portfolioIndex = prevPortIndex * (1 + returnPercent);
    }

    // Benchmark base 100 Index
    let benchmarkIndex: number | null = null;
    const prevBenchIndex = monthlyValuations[j - 1].benchmarkIndex;
    if (prevBenchIndex !== null && benchmarkReturnPercent !== null) {
      benchmarkIndex = prevBenchIndex * (1 + benchmarkReturnPercent);
    } else if (prevBenchIndex === null && bCurr !== null) {
      benchmarkIndex = 100;
    }

    monthlyValuations.push({
      date: dCurr,
      valuationCents: vCurr,
      netCashFlowCents,
      dividendsCents,
      returnPercent,
      benchmarkReturnPercent,
      portfolioIndex,
      benchmarkIndex,
    });
  }

  // 2. Compute performance metrics from return series
  const returns = monthlyValuations.map((v) => v.returnPercent).slice(1);
  const benchReturns = monthlyValuations.map((v) => v.benchmarkReturnPercent).slice(1);
  const k = returns.length; // Number of periods

  // A. Performance from origin
  let perfFromOrigin: number | null = null;
  if (k > 0 && returns.every((r) => r !== null)) {
    perfFromOrigin = returns.reduce((acc: number, r) => acc * (1 + r!), 1) - 1;
  }

  let benchmarkPerfFromOrigin: number | null = null;
  if (k > 0 && benchmark && benchReturns.every((r) => r !== null)) {
    benchmarkPerfFromOrigin = benchReturns.reduce((acc: number, r) => acc * (1 + r!), 1) - 1;
  }

  // B. Performance 12 Months
  let perf12Months: number | null = null;
  let benchmarkPerf12Months: number | null = null;
  if (k >= 12) {
    const last12Returns = returns.slice(k - 12);
    if (last12Returns.every((r) => r !== null)) {
      perf12Months = last12Returns.reduce((acc: number, r) => acc * (1 + r!), 1) - 1;
    }

    const last12BenchReturns = benchReturns.slice(k - 12);
    if (benchmark && last12BenchReturns.every((r) => r !== null)) {
      benchmarkPerf12Months = last12BenchReturns.reduce((acc: number, r) => acc * (1 + r!), 1) - 1;
    }
  }

  // C. Annualized Volatility
  let annualizedVolatility: number | null = null;
  if (k >= 2 && returns.every((r) => r !== null)) {
    const validReturns = returns as number[];
    const avg = validReturns.reduce((a, b) => a + b, 0) / k;
    const variance = validReturns.reduce((acc, r) => acc + Math.pow(r - avg, 2), 0) / (k - 1);
    const monthlyVol = Math.sqrt(variance);
    annualizedVolatility = monthlyVol * Math.sqrt(12);
  }

  // D. Max Drawdown
  let maxDrawdown: number | null = null;
  const indexes = monthlyValuations.map((v) => v.portfolioIndex);
  if (indexes.every((idx) => idx !== null)) {
    const validIndexes = indexes as number[];
    let peak = validIndexes[0];
    let maxDd = 0;
    for (const val of validIndexes) {
      if (val > peak) peak = val;
      const dd = peak > 0 ? (peak - val) / peak : 0;
      if (dd > maxDd) maxDd = dd;
    }
    maxDrawdown = maxDd;
  }

  // E. Sharpe Ratio
  let sharpeRatio: number | null = null;
  // Requires at least 6 periods of history
  if (
    k >= 6 &&
    perfFromOrigin !== null &&
    annualizedVolatility !== null &&
    annualizedVolatility > 0
  ) {
    // Annualize return over the history length
    const annualizedReturn = Math.pow(1 + perfFromOrigin, 12 / k) - 1;
    sharpeRatio = (annualizedReturn - 0.02) / annualizedVolatility;
  }

  const cashFlowComparison = computeCashFlowComparison(
    today,
    transactions,
    assets,
    prices,
    fxRates,
    benchmark,
    targetCurrency,
    splits
  );

  return {
    hasHistory: true,
    benchmarkSymbol: benchmark
      ? benchmark.symbol === 'MSCI_WORLD'
        ? 'CW8'
        : benchmark.symbol
      : null,
    benchmarkName: benchmark ? 'MSCI World' : null,
    perfFromOrigin,
    perf12Months,
    annualizedVolatility,
    maxDrawdown,
    sharpeRatio,
    benchmarkPerfFromOrigin,
    benchmarkPerf12Months,
    ...cashFlowComparison,
    monthlyValuations,
  };
}
