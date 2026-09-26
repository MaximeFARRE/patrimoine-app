import { describe, expect, it } from 'vitest';

import type { Asset, PortfolioTransaction } from '@/lib/domain/portfolio';

import { buildPocketContributingAssets } from './pocket-contributing-assets';

const asset: Asset = {
  id: 1,
  symbol: 'WORLD',
  name: 'ETF Monde',
  assetType: 'etf',
  currency: 'EUR',
};

function transaction(
  id: number,
  date: string,
  type: 'ACHAT' | 'VENTE',
  quantity: number
): PortfolioTransaction {
  return {
    id,
    accountId: 1,
    personId: 1,
    bookedAt: date,
    label: type,
    category: null,
    direction: type === 'ACHAT' ? 'outflow' : 'inflow',
    amountCents: 10_000,
    transactionType: type,
    assetId: 1,
    quantity,
    unitPriceCents: 10_000,
    feesCents: 0,
  };
}

describe('buildPocketContributingAssets', () => {
  it('keeps closed holding periods alongside current holdings', () => {
    const result = buildPocketContributingAssets({
      assets: [asset],
      transactions: [
        transaction(1, '2024-01-10', 'ACHAT', 2),
        transaction(2, '2024-06-10', 'VENTE', 2),
        transaction(3, '2025-02-01', 'ACHAT', 3),
      ],
      activeAssetIds: new Set([1]),
      valueByAsset: new Map([[1, 15_000]]),
      pocketValueCents: 20_000,
    });

    expect(result).toEqual([
      expect.objectContaining({
        entryDate: '2025-02-01',
        exitDate: null,
        isActive: true,
        currentValueCents: 15_000,
        currentWeightPercent: 75,
      }),
      expect.objectContaining({
        entryDate: '2024-01-10',
        exitDate: '2024-06-10',
        isActive: false,
        currentValueCents: 0,
        currentWeightPercent: 0,
      }),
    ]);
  });
});
