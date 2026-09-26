import { describe, expect, it } from 'vitest';

import type { Asset, PortfolioTransaction, Price } from '@/lib/domain/portfolio';
import type { ExposureProfile } from '@/lib/domain/portfolio-transparency';

import { buildPocketWeightHistory } from './pocket-weight-history';

const assets: Asset[] = [
  { id: 1, symbol: 'US', name: 'US', assetType: 'etf', currency: 'EUR' },
  { id: 2, symbol: 'WORLD', name: 'World', assetType: 'etf', currency: 'EUR' },
];
const transactions: PortfolioTransaction[] = [
  {
    id: 1,
    accountId: 1,
    personId: 1,
    bookedAt: '2025-01-01',
    label: 'Achat US',
    category: null,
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
    bookedAt: '2025-02-01',
    label: 'Achat World',
    category: null,
    direction: 'outflow',
    amountCents: 30_000,
    transactionType: 'ACHAT',
    assetId: 2,
    quantity: 1,
    unitPriceCents: 30_000,
    feesCents: 0,
  },
];
const prices: Price[] = [
  { assetId: 1, date: '2025-01-01', priceCents: 10_000, currency: 'EUR' },
  { assetId: 1, date: '2025-02-01', priceCents: 10_000, currency: 'EUR' },
  { assetId: 2, date: '2025-02-01', priceCents: 30_000, currency: 'EUR' },
];
const profiles: ExposureProfile[] = [
  {
    assetId: 1,
    assetClass: 'ETF',
    geography: 'États-Unis',
    style: null,
    theme: null,
    pocketKey: 'US',
    benchmarkKey: 'SP500',
    transparencyMode: 'index_proxy',
    referenceIndex: 'S&P 500',
    proxyTicker: 'SPY',
    source: 'manual',
  },
  {
    assetId: 2,
    assetClass: 'ETF',
    geography: 'Monde développé',
    style: null,
    theme: null,
    pocketKey: 'WORLD',
    benchmarkKey: 'MSCI_WORLD',
    transparencyMode: 'index_proxy',
    referenceIndex: 'MSCI World',
    proxyTicker: 'URTH',
    source: 'manual',
  },
];

describe('buildPocketWeightHistory', () => {
  it('calculates each pocket share from historical positions', () => {
    const result = buildPocketWeightHistory({
      dates: ['2025-01-01', '2025-02-01'],
      transactions,
      assets,
      prices,
      fxRates: [],
      splits: [],
      profiles,
    });

    expect(result).toEqual([
      { date: '2025-01-01', weights: { US: 100 } },
      { date: '2025-02-01', weights: { US: 25, WORLD: 75 } },
    ]);
  });
});
