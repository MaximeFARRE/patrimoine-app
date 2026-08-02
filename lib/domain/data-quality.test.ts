import { describe, expect, it } from 'vitest';

import { computeDataQualitySummary, type DataQualityInput } from './data-quality';

const baseInput: DataQualityInput = {
  referenceDate: '2026-05-31',
  transactions: [
    { id: 1, bookedAt: '2026-05-10', category: 'Salaire' },
    { id: 2, bookedAt: '2026-04-12', category: 'Courses' },
  ],
  accounts: [
    {
      id: 1,
      name: 'Compte courant',
      accountType: 'checking',
      institution: 'Banque',
      transactionCount: 2,
      latestTransactionDate: '2026-05-10',
    },
  ],
  assets: [
    {
      id: 1,
      symbol: 'CW8',
      name: 'MSCI World',
      currency: 'EUR',
      activeQuantity: 10,
      latestPriceDate: '2026-05-30',
    },
  ],
  fxRates: [],
  importBatches: [{ id: 1, importedAt: '2026-05-30T08:00:00.000Z', status: 'committed' }],
  credits: [],
  expectedCashflowMonths: 2,
};

describe('data quality diagnostics', () => {
  it('returns a perfect score when required data is fresh and complete', () => {
    const summary = computeDataQualitySummary(baseInput);

    expect(summary.score).toBe(100);
    expect(summary.issues).toEqual([]);
    expect(summary.highCount).toBe(0);
    expect(summary.mediumCount).toBe(0);
    expect(summary.lowCount).toBe(0);
  });

  it('detects missing categories, stale accounts, missing prices, missing FX and missing credit contracts', () => {
    const summary = computeDataQualitySummary({
      ...baseInput,
      transactions: [
        { id: 1, bookedAt: '2026-05-10', category: null },
        { id: 2, bookedAt: '2026-04-12', category: 'Non classe' },
      ],
      accounts: [
        {
          id: 1,
          name: 'Compte courant',
          accountType: 'checking',
          institution: '',
          transactionCount: 0,
          latestTransactionDate: null,
        },
        {
          id: 2,
          name: 'Credit immobilier',
          accountType: 'loan',
          institution: 'Banque',
          transactionCount: 1,
          latestTransactionDate: '2026-01-01',
        },
      ],
      assets: [
        {
          id: 1,
          symbol: 'AAPL',
          name: 'Apple',
          currency: 'USD',
          activeQuantity: 3,
          latestPriceDate: null,
        },
      ],
      fxRates: [],
      credits: [],
    });

    expect(summary.issues.map((issue) => issue.id)).toEqual([
      'uncategorized-transactions',
      'accounts-without-institution',
      'stale-accounts',
      'assets-without-prices',
      'assets-without-fx',
      'credits-without-contract',
    ]);
    expect(summary.highCount).toBe(3);
    expect(summary.mediumCount).toBe(2);
    expect(summary.lowCount).toBe(1);
    expect(summary.score).toBe(15);
  });

  it('detects stale imports, stale prices and incomplete cashflow months', () => {
    const summary = computeDataQualitySummary({
      ...baseInput,
      transactions: [{ id: 1, bookedAt: '2026-05-10', category: 'Salaire' }],
      assets: [
        {
          id: 1,
          symbol: 'CW8',
          name: 'MSCI World',
          currency: 'EUR',
          activeQuantity: 10,
          latestPriceDate: '2026-05-01',
        },
      ],
      importBatches: [{ id: 1, importedAt: '2026-03-01T08:00:00.000Z', status: 'committed' }],
      expectedCashflowMonths: 3,
    });

    expect(summary.issues.map((issue) => issue.id)).toEqual([
      'stale-asset-prices',
      'stale-imports',
      'incomplete-cashflow-months',
    ]);
    expect(summary.score).toBe(70);
  });

  it('accepts infrequent valuations for non-listed assets', () => {
    const summary = computeDataQualitySummary({
      ...baseInput,
      assets: [
        {
          id: 1,
          symbol: 'SCPI00000001',
          name: 'SCPI Test',
          assetType: 'autre',
          currency: 'EUR',
          activeQuantity: 10,
          latestPriceDate: '2025-01-01',
        },
      ],
    });

    expect(summary.issues.map((issue) => issue.id)).not.toContain('stale-asset-prices');
  });

  it('ignores inactive assets for market data checks', () => {
    const summary = computeDataQualitySummary({
      ...baseInput,
      assets: [
        {
          id: 1,
          symbol: 'AAPL',
          name: 'Apple',
          currency: 'USD',
          activeQuantity: 0,
          latestPriceDate: null,
        },
      ],
    });

    expect(summary.issues).toEqual([]);
  });
});
