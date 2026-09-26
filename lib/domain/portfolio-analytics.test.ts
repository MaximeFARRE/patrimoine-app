import { describe, expect, it } from 'vitest';
import {
  getMonthlyDates,
  computeMonthlyFlows,
  computePortfolioAnalytics,
  findBenchmarkAsset,
} from './portfolio-analytics';
import type { Asset, Price, FxRate, PortfolioTransaction } from './portfolio';

describe('portfolio performance analytics domain module', () => {
  describe('getMonthlyDates', () => {
    it('generates end-of-month dates correctly across years', () => {
      const dates = getMonthlyDates('2025-11-15', '2026-02-10');
      expect(dates).toEqual(['2025-11-15', '2025-11-30', '2025-12-31', '2026-01-31', '2026-02-10']);
    });

    it('works correctly when dates are in the same month', () => {
      const dates = getMonthlyDates('2026-06-02', '2026-06-06');
      expect(dates).toEqual(['2026-06-02', '2026-06-06']);
    });

    it('does not duplicate end-of-month if current date is end-of-month', () => {
      const dates = getMonthlyDates('2026-01-05', '2026-03-31');
      expect(dates).toEqual(['2026-01-05', '2026-01-31', '2026-02-28', '2026-03-31']);
    });
  });

  describe('findBenchmarkAsset', () => {
    const assets: Asset[] = [
      { id: 1, symbol: 'AAPL', name: 'Apple Inc.', assetType: 'action', currency: 'USD' },
      { id: 2, symbol: 'CW8', name: 'Amundi MSCI World', assetType: 'etf', currency: 'EUR' },
      { id: 3, symbol: 'IWDA', name: 'iShares Core MSCI World', assetType: 'etf', currency: 'EUR' },
      {
        id: 4,
        symbol: 'FR0010315770',
        name: 'Amundi MSCI World II',
        assetType: 'etf',
        currency: 'EUR',
      },
    ];

    it('prefers the MSCI World fund with the longest history', () => {
      expect(findBenchmarkAsset(assets)?.symbol).toBe('FR0010315770');
    });

    it('finds IWDA if the preferred MSCI World funds are not present', () => {
      const subAssets = [assets[0], assets[2]];
      expect(findBenchmarkAsset(subAssets)?.symbol).toBe('IWDA');
    });

    it('does not use an unrelated ETF as the benchmark', () => {
      const subAssets = [
        assets[0],
        { id: 4, symbol: 'VUSA', name: 'Vanguard S&P 500', assetType: 'etf', currency: 'USD' },
      ];
      expect(findBenchmarkAsset(subAssets)).toBeNull();
    });
  });

  describe('computeMonthlyFlows', () => {
    const assets: Asset[] = [
      { id: 1, symbol: 'AAPL', name: 'Apple Inc.', assetType: 'action', currency: 'USD' },
      { id: 2, symbol: 'CW8', name: 'Amundi MSCI World', assetType: 'etf', currency: 'EUR' },
    ];

    const fxRates: FxRate[] = [
      { baseCcy: 'USD', quoteCcy: 'EUR', asof: '2026-01-01', rate: 0.9 }, // 1 USD = 0.9 EUR
    ];

    const transactions: PortfolioTransaction[] = [
      {
        id: 1,
        accountId: 1,
        personId: 1,
        bookedAt: '2026-01-02',
        label: 'Achat AAPL',
        category: 'Investissement',
        direction: 'outflow',
        amountCents: 9000,
        transactionType: 'ACHAT',
        assetId: 1,
        quantity: 10,
        unitPriceCents: 1000, // 1000 USD cents = 10 USD
        feesCents: 0,
      },
      {
        id: 2,
        accountId: 1,
        personId: 1,
        bookedAt: '2026-01-15',
        label: 'Vente AAPL',
        category: 'Investissement',
        direction: 'inflow',
        amountCents: 4500,
        transactionType: 'VENTE',
        assetId: 1,
        quantity: 5,
        unitPriceCents: 1100, // 5500 USD cents * 0.9 = 4950 EUR cents
        feesCents: 0,
      },
      {
        id: 3,
        accountId: 1,
        personId: 1,
        bookedAt: '2026-01-20',
        label: 'Dividende AAPL',
        category: 'Revenus',
        direction: 'inflow',
        amountCents: 500, // 500 EUR cents (5 EUR)
        transactionType: 'DIVIDENDE',
        assetId: 1,
        quantity: 0,
        unitPriceCents: 0,
        feesCents: 0,
      },
      {
        id: 4,
        accountId: 1,
        personId: 1,
        bookedAt: '2026-01-21',
        label: 'Intérêts Trade Republic',
        category: 'Intérêts',
        direction: 'inflow',
        amountCents: 250,
        transactionType: null,
        assetId: null,
        quantity: null,
        unitPriceCents: null,
        feesCents: 0,
      },
      {
        id: 5,
        accountId: 1,
        personId: 1,
        bookedAt: '2026-01-22',
        label: 'Frais de gestion support',
        category: 'Frais de gestion assurance-vie',
        direction: 'outflow',
        amountCents: 0,
        transactionType: 'VENTE',
        assetId: 2,
        quantity: 0.1,
        unitPriceCents: 0,
        feesCents: 5000,
      },
    ];

    it('calculates cash flows and dividends in target currency correctly', () => {
      // For ACHAT: 10 * 1000 = 10000 USD cents. * 0.9 = 9000 EUR cents.
      // For VENTE: 5 * 1100 = 5500 USD cents. * 0.9 = 4950 EUR cents.
      // Net Cash Flow = 9000 - 4950 = 4050 EUR cents.
      // Dividends = 500 EUR cents.
      // Interest on remunerated cash is not a portfolio asset return.
      // In-kind Linxea fees reduce units but are not an external cash flow.
      const flows = computeMonthlyFlows(
        '2026-01-01',
        '2026-01-31',
        transactions,
        assets,
        fxRates,
        'EUR'
      );
      expect(flows.netCashFlowCents).toBe(4050);
      expect(flows.weightedCashFlowCents).toBe(6060);
      expect(flows.dividendsCents).toBe(500);
    });
  });

  describe('computePortfolioAnalytics', () => {
    const assets: Asset[] = [
      { id: 1, symbol: 'CW8', name: 'Amundi MSCI World', assetType: 'etf', currency: 'EUR' },
    ];

    const fxRates: FxRate[] = [];

    it('returns empty states if no transactions', () => {
      const res = computePortfolioAnalytics([], assets, [], [], 'EUR');
      expect(res.hasHistory).toBe(false);
      expect(res.perfFromOrigin).toBeNull();
    });

    it('computes correct returns, volatility, drawdown and benchmark returns with history', () => {
      // 3 months of transactions: Jan, Feb, Mar 2026
      const transactions: PortfolioTransaction[] = [
        {
          id: 1,
          accountId: 1,
          personId: 1,
          bookedAt: '2026-01-15',
          label: 'Achat CW8',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 100000,
          transactionType: 'ACHAT',
          assetId: 1,
          quantity: 10,
          unitPriceCents: 10000, // 100.00 EUR
          feesCents: 0,
        },
      ];

      const prices: Price[] = [
        { assetId: 1, date: '2025-12-31', priceCents: 9000, currency: 'EUR' },
        { assetId: 1, date: '2026-01-15', priceCents: 10000, currency: 'EUR' },
        { assetId: 1, date: '2026-01-31', priceCents: 10000, currency: 'EUR' }, // Val: 100000. Inflow: 100000. Return = (100000-100000)/100000 = 0%
        { assetId: 1, date: '2026-02-28', priceCents: 11000, currency: 'EUR' }, // Val: 110000. Return = (110000-100000)/100000 = 10%
        { assetId: 1, date: '2026-03-31', priceCents: 9900, currency: 'EUR' }, // Val: 99000. Return = (99000-110000)/110000 = -10%
      ];

      // We calculate analytics up to 2026-03-31
      const res = computePortfolioAnalytics(
        transactions,
        assets,
        prices,
        fxRates,
        'EUR',
        '2026-03-31'
      );

      expect(res.hasHistory).toBe(true);
      expect(res.benchmarkSymbol).toBe('CW8');
      expect(res.benchmarkName).toBe('MSCI World');

      // Returns series:
      // Month 1 (Jan 2026): R_1 = 0%
      // Month 2 (Feb 2026): R_2 = 10%
      // Month 3 (Mar 2026): R_3 = -10%
      // Compounded performance from origin: (1 + 0) * (1 + 0.10) * (1 - 0.10) - 1 = 1 * 1.1 * 0.9 - 1 = 0.99 - 1 = -1%
      expect(res.perfFromOrigin).toBeCloseTo(-0.01, 5);

      // Volatility (monthly):
      // returns = [0, 0.1, -0.1]
      // mean = 0
      // diffs^2 = [0, 0.01, 0.01] -> sum = 0.02
      // variance = 0.02 / (3 - 1) = 0.01
      // monthly vol = sqrt(0.01) = 0.1 (10%)
      // annualized vol = 0.1 * sqrt(12) = 0.34641 (34.64%)
      expect(res.annualizedVolatility).toBeCloseTo(0.1 * Math.sqrt(12), 5);

      // Drawdown:
      // Indexes: Dec 31: 100, Jan 31: 100, Feb 28: 110, Mar 31: 99
      // Peak at Jan 31: 100 -> DD = 0
      // Peak at Feb 28: 110 -> DD = 0
      // Peak at Mar 31: 110 -> DD = (110 - 99)/110 = 11 / 110 = 10%
      // Max Drawdown should be 10% (0.10)
      expect(res.maxDrawdown).toBeCloseTo(0.1, 5);

      // Sharpe Ratio requires at least 6 periods. Here k = 3, so it should be null.
      expect(res.sharpeRatio).toBeNull();

      // Benchmark and portfolio use the same CW8 holding over the same investment period.
      expect(res.benchmarkPerfFromOrigin).toBeCloseTo(-0.01, 5);
    });

    it('compares TWR and identical cash flows with the MSCI World benchmark', () => {
      const comparisonAssets: Asset[] = [
        { id: 1, symbol: 'AAPL', name: 'Apple', assetType: 'action', currency: 'EUR' },
        { id: 2, symbol: 'CW8', name: 'Amundi MSCI World', assetType: 'etf', currency: 'EUR' },
      ];
      const transactions: PortfolioTransaction[] = [
        {
          id: 1,
          accountId: 1,
          personId: 1,
          bookedAt: '2026-01-15',
          label: 'Achat AAPL',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 100000,
          transactionType: 'ACHAT',
          assetId: 1,
          quantity: 10,
          unitPriceCents: 10000,
          feesCents: 0,
        },
      ];
      const prices: Price[] = [
        { assetId: 1, date: '2026-01-15', priceCents: 10000, currency: 'EUR' },
        { assetId: 1, date: '2026-03-31', priceCents: 12000, currency: 'EUR' },
        { assetId: 2, date: '2026-01-15', priceCents: 20000, currency: 'EUR' },
        { assetId: 2, date: '2026-03-31', priceCents: 22000, currency: 'EUR' },
      ];

      const res = computePortfolioAnalytics(
        transactions,
        comparisonAssets,
        prices,
        [],
        'EUR',
        '2026-03-31'
      );

      expect(res.perfFromOrigin).toBeCloseTo(0.2);
      expect(res.benchmarkPerfFromOrigin).toBeCloseTo(0.1);
      expect(res.cashFlowPortfolioValueCents).toBe(120000);
      expect(res.cashFlowBenchmarkValueCents).toBe(110000);
      expect(res.cashFlowDifferenceCents).toBe(10000);
      expect(res.cashFlowDifferencePercent).toBeCloseTo(0.1 / 1.1);
    });

    it('does not draw a synthetic benchmark before its first market price', () => {
      const transactions: PortfolioTransaction[] = [
        {
          id: 1,
          accountId: 1,
          personId: 1,
          bookedAt: '2026-01-15',
          label: 'Achat CW8',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 100000,
          transactionType: 'ACHAT',
          assetId: 1,
          quantity: 10,
          unitPriceCents: 10000,
          feesCents: 0,
        },
      ];
      const prices: Price[] = [
        { assetId: 1, date: '2026-01-31', priceCents: 10000, currency: 'EUR' },
        { assetId: 1, date: '2026-02-28', priceCents: 11000, currency: 'EUR' },
      ];

      const res = computePortfolioAnalytics(
        transactions,
        assets.slice(0, 1),
        prices,
        [],
        'EUR',
        '2026-02-28'
      );

      expect(res.monthlyValuations[0].benchmarkIndex).toBeNull();
      expect(res.monthlyValuations[1].benchmarkIndex).toBe(100);
      expect(res.monthlyValuations[2].benchmarkIndex).toBeCloseTo(110);
      expect(res.benchmarkPerfFromOrigin).toBeNull();
    });

    it('does not reconstruct historical valuations with a future FX rate', () => {
      const usdAssets: Asset[] = [
        { id: 1, symbol: 'AAPL', name: 'Apple Inc.', assetType: 'action', currency: 'USD' },
      ];
      const transactions: PortfolioTransaction[] = [
        {
          id: 1,
          accountId: 1,
          personId: 1,
          bookedAt: '2023-02-10',
          label: 'Achat AAPL',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 9000,
          transactionType: 'ACHAT',
          assetId: 1,
          quantity: 10,
          unitPriceCents: 1000,
          feesCents: 0,
        },
      ];
      const prices: Price[] = [
        { assetId: 1, date: '2023-03-31', priceCents: 1100, currency: 'USD' },
      ];
      const laterFxRates: FxRate[] = [
        { baseCcy: 'USD', quoteCcy: 'EUR', asof: '2026-01-01', rate: 0.9 },
      ];

      const res = computePortfolioAnalytics(
        transactions,
        usdAssets,
        prices,
        laterFxRates,
        'EUR',
        '2023-03-31'
      );

      expect(res.monthlyValuations.map((row) => row.valuationCents)).toEqual([null, null, null]);
      expect(res.perfFromOrigin).toBeNull();
    });
  });
});
