import {
  getAssetDisplayLabel,
  type Asset,
  type AssetSplit,
  type PortfolioTransaction,
  type Price,
} from '../../lib/domain/portfolio';

export type AssetPerformanceSeries = {
  assetId: number;
  assetType: string;
  currency: string;
  entryDate: string;
  entryPriceCents: number;
  label: string;
  points: Array<{
    date: string;
    performance: number;
    priceCents: number;
  }>;
};

type ComparisonInput = {
  activeAssetIds: number[];
  assets: Asset[];
  entryPricesByAssetId?: Map<number, number>;
  prices: Price[];
  splits?: AssetSplit[];
  transactions: PortfolioTransaction[];
};

export function buildAssetPerformanceComparison({
  activeAssetIds,
  assets,
  entryPricesByAssetId = new Map(),
  prices,
  splits = [],
  transactions,
}: ComparisonInput): AssetPerformanceSeries[] {
  const activeIds = new Set(activeAssetIds);
  const assetsById = new Map(assets.map((asset) => [asset.id, asset]));

  return [...activeIds]
    .map((assetId) => {
      const asset = assetsById.get(assetId);
      const firstPurchase = transactions
        .filter(
          (transaction) =>
            transaction.assetId === assetId &&
            transaction.transactionType === 'ACHAT' &&
            transaction.unitPriceCents !== null &&
            transaction.unitPriceCents > 0
        )
        .sort(
          (left, right) => left.bookedAt.localeCompare(right.bookedAt) || left.id - right.id
        )[0];

      if (!asset || !firstPurchase || firstPurchase.unitPriceCents === null) {
        return null;
      }

      const splitFactor = splits
        .filter((split) => split.assetId === assetId && split.date > firstPurchase.bookedAt)
        .reduce((factor, split) => factor * split.ratio, 1);
      const splitAdjustedEntryPrice = firstPurchase.unitPriceCents / splitFactor;
      const nearbyMarketPrice = prices
        .filter(
          (price) =>
            price.assetId === assetId &&
            price.date >= firstPurchase.bookedAt &&
            daysBetween(firstPurchase.bookedAt, price.date) <= 7 &&
            price.priceCents > 0
        )
        .sort((left, right) => left.date.localeCompare(right.date))[0]?.priceCents;
      const priceRatio = nearbyMarketPrice ? splitAdjustedEntryPrice / nearbyMarketPrice : 1;
      const fallbackEntryPrice =
        nearbyMarketPrice && (priceRatio >= 1.8 || priceRatio <= 0.55)
          ? nearbyMarketPrice
          : splitAdjustedEntryPrice;
      const entryPriceCents = entryPricesByAssetId.get(assetId) ?? fallbackEntryPrice;

      const marketPoints = prices
        .filter(
          (price) =>
            price.assetId === assetId && price.date > firstPurchase.bookedAt && price.priceCents > 0
        )
        .sort((left, right) => left.date.localeCompare(right.date))
        .map((price) => ({
          date: price.date,
          performance: price.priceCents / entryPriceCents - 1,
          priceCents: price.priceCents,
        }));

      return {
        assetId,
        assetType: asset.assetType,
        currency: asset.currency,
        entryDate: firstPurchase.bookedAt,
        entryPriceCents,
        label: getAssetDisplayLabel(asset),
        points: [
          {
            date: firstPurchase.bookedAt,
            performance: 0,
            priceCents: entryPriceCents,
          },
          ...marketPoints,
        ],
      };
    })
    .filter((series): series is AssetPerformanceSeries => series !== null)
    .sort((left, right) => left.label.localeCompare(right.label));
}

function daysBetween(startDate: string, endDate: string): number {
  return Math.floor(
    (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000
  );
}
