import { describe, expect, it } from 'vitest';

import type { Asset, PortfolioTransaction, Price } from '../../lib/domain/portfolio';
import { buildAssetPerformanceComparison } from './asset-performance-comparison';

const assets: Asset[] = [
  { id: 1, symbol: 'ENERGIE', name: 'ETF énergie', assetType: 'etf', currency: 'EUR' },
  { id: 2, symbol: 'MONDE', name: 'ETF monde', assetType: 'etf', currency: 'EUR' },
];

const purchases: PortfolioTransaction[] = [
  {
    id: 1,
    accountId: 1,
    personId: 1,
    bookedAt: '2020-03-10',
    label: 'Achat énergie',
    category: 'Epargne',
    direction: 'outflow',
    amountCents: 10_000,
    transactionType: 'ACHAT',
    assetId: 1,
    quantity: 1,
    unitPriceCents: 10_000,
    feesCents: 0,
  },
  {
    id: 2,
    accountId: 1,
    personId: 1,
    bookedAt: '2022-06-15',
    label: 'Achat monde',
    category: 'Epargne',
    direction: 'outflow',
    amountCents: 20_000,
    transactionType: 'ACHAT',
    assetId: 2,
    quantity: 1,
    unitPriceCents: 20_000,
    feesCents: 0,
  },
];

const prices: Price[] = [
  { assetId: 1, date: '2020-01-02', priceCents: 8_000, currency: 'EUR' },
  { assetId: 1, date: '2021-01-02', priceCents: 12_000, currency: 'EUR' },
  { assetId: 1, date: '2023-01-02', priceCents: 15_000, currency: 'EUR' },
  { assetId: 2, date: '2021-01-02', priceCents: 18_000, currency: 'EUR' },
  { assetId: 2, date: '2023-01-02', priceCents: 22_000, currency: 'EUR' },
];

describe('asset performance comparison', () => {
  it('starts each active asset at zero on its own first purchase date', () => {
    const result = buildAssetPerformanceComparison({
      activeAssetIds: [1, 2],
      assets,
      prices,
      transactions: purchases,
    });

    expect(result[0].points.map(({ date, priceCents }) => ({ date, priceCents }))).toEqual([
      { date: '2020-03-10', priceCents: 10_000 },
      { date: '2021-01-02', priceCents: 12_000 },
      { date: '2023-01-02', priceCents: 15_000 },
    ]);
    expect(result[0].points.map((point) => point.performance)).toEqual([
      0,
      expect.closeTo(0.2),
      expect.closeTo(0.5),
    ]);
    expect(result[1].points.map(({ date, priceCents }) => ({ date, priceCents }))).toEqual([
      { date: '2022-06-15', priceCents: 20_000 },
      { date: '2023-01-02', priceCents: 22_000 },
    ]);
    expect(result[1].points.map((point) => point.performance)).toEqual([0, expect.closeTo(0.1)]);
  });

  it('only returns assets that are currently active in the portfolio', () => {
    const result = buildAssetPerformanceComparison({
      activeAssetIds: [2],
      assets,
      prices,
      transactions: purchases,
    });

    expect(result.map((series) => series.assetId)).toEqual([2]);
  });

  it('adjusts the entry price for splits after the first purchase', () => {
    const result = buildAssetPerformanceComparison({
      activeAssetIds: [1],
      assets,
      prices: [{ assetId: 1, date: '2024-01-02', priceCents: 6_000, currency: 'EUR' }],
      splits: [{ assetId: 1, date: '2023-01-01', ratio: 2 }],
      transactions: purchases,
    });

    expect(result[0].entryPriceCents).toBe(5_000);
    expect(result[0].points.at(-1)?.performance).toBeCloseTo(0.2);
  });

  it('uses a nearby adjusted market price when historical split data is missing', () => {
    const result = buildAssetPerformanceComparison({
      activeAssetIds: [1],
      assets,
      prices: [
        { assetId: 1, date: '2020-03-11', priceCents: 5_000, currency: 'EUR' },
        { assetId: 1, date: '2021-01-02', priceCents: 6_000, currency: 'EUR' },
      ],
      transactions: purchases,
    });

    expect(result[0].entryPriceCents).toBe(5_000);
    expect(result[0].points.at(-1)?.performance).toBeCloseTo(0.2);
  });

  it('uses the portfolio average entry price when it is available', () => {
    const result = buildAssetPerformanceComparison({
      activeAssetIds: [1],
      assets,
      entryPricesByAssetId: new Map([[1, 8_000]]),
      prices: [{ assetId: 1, date: '2021-01-02', priceCents: 12_000, currency: 'EUR' }],
      transactions: purchases,
    });

    expect(result[0].entryPriceCents).toBe(8_000);
    expect(result[0].points.at(-1)?.performance).toBeCloseTo(0.5);
  });
});
