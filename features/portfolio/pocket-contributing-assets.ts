import type { Asset, PortfolioTransaction } from '../../lib/domain/portfolio';

import type { PocketContributingAsset } from './transparency-types';

export function buildPocketContributingAssets({
  assets,
  transactions,
  activeAssetIds,
  valueByAsset,
  pocketValueCents,
}: {
  assets: Asset[];
  transactions: PortfolioTransaction[];
  activeAssetIds: Set<number>;
  valueByAsset: Map<number, number>;
  pocketValueCents: number;
}): PocketContributingAsset[] {
  const assetMap = new Map(assets.map((asset) => [asset.id, asset]));
  const transactionsByAsset = new Map<number, PortfolioTransaction[]>();
  for (const transaction of transactions) {
    if (transaction.assetId === null || transaction.quantity === null) continue;
    const items = transactionsByAsset.get(transaction.assetId) ?? [];
    items.push(transaction);
    transactionsByAsset.set(transaction.assetId, items);
  }

  const periods: PocketContributingAsset[] = [];
  for (const [assetId, assetTransactions] of transactionsByAsset) {
    const asset = assetMap.get(assetId);
    if (!asset) continue;
    let quantity = 0;
    let entryDate: string | null = null;
    for (const transaction of [...assetTransactions].sort(
      (a, b) => a.bookedAt.localeCompare(b.bookedAt) || a.id - b.id
    )) {
      if (transaction.transactionType !== 'ACHAT' && transaction.transactionType !== 'VENTE') {
        continue;
      }
      const previousQuantity = quantity;
      const transactionQuantity = transaction.quantity;
      if (transactionQuantity === null) continue;
      quantity +=
        transaction.transactionType === 'ACHAT' ? transactionQuantity : -transactionQuantity;
      if (previousQuantity <= 0 && quantity > 0) entryDate = transaction.bookedAt;
      if (previousQuantity > 0 && quantity <= 0 && entryDate) {
        periods.push(buildContributingAsset(asset, entryDate, transaction.bookedAt, false, 0, 0));
        entryDate = null;
      }
    }
    if (entryDate && activeAssetIds.has(assetId)) {
      const currentValueCents = valueByAsset.get(assetId) ?? 0;
      const currentWeightPercent =
        pocketValueCents > 0 ? (currentValueCents / pocketValueCents) * 100 : 0;
      periods.push(
        buildContributingAsset(
          asset,
          entryDate,
          null,
          true,
          currentValueCents,
          currentWeightPercent
        )
      );
    }
  }

  return periods.sort(
    (a, b) => Number(b.isActive) - Number(a.isActive) || b.entryDate.localeCompare(a.entryDate)
  );
}

function buildContributingAsset(
  asset: Asset,
  entryDate: string,
  exitDate: string | null,
  isActive: boolean,
  currentValueCents: number,
  currentWeightPercent: number
): PocketContributingAsset {
  return {
    assetId: asset.id,
    symbol: asset.symbol,
    name: asset.name,
    entryDate,
    exitDate,
    isActive,
    currentValueCents,
    currentWeightPercent,
  };
}
