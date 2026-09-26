import {
  computePortfolioPositions,
  type Asset,
  type AssetSplit,
  type FxRate,
  type PortfolioTransaction,
  type Price,
} from '../../lib/domain/portfolio';
import type { ExposureProfile } from '../../lib/domain/portfolio-transparency';

import type { PocketWeightHistoryPoint } from './transparency-types';

export const UNCLASSIFIED_POCKET_KEY = 'UNCLASSIFIED';

export function buildPocketWeightHistory({
  dates,
  transactions,
  assets,
  prices,
  fxRates,
  splits,
  profiles,
}: {
  dates: string[];
  transactions: PortfolioTransaction[];
  assets: Asset[];
  prices: Price[];
  fxRates: FxRate[];
  splits: AssetSplit[];
  profiles: ExposureProfile[];
}): PocketWeightHistoryPoint[] {
  const profileMap = new Map(profiles.map((profile) => [profile.assetId, profile]));

  return dates.flatMap((date) => {
    const summary = computePortfolioPositions(
      transactions.filter((transaction) => transaction.bookedAt <= date),
      assets,
      prices.filter((price) => price.date <= date),
      fxRates,
      'EUR',
      [],
      splits.filter((split) => split.date <= date)
    );
    const valuesByPocket = new Map<string, number>();
    for (const position of summary.positions) {
      if (position.quantity <= 0 || position.totalValuationTargetCents === null) continue;
      const pocketKey = profileMap.get(position.assetId)?.pocketKey ?? UNCLASSIFIED_POCKET_KEY;
      valuesByPocket.set(
        pocketKey,
        (valuesByPocket.get(pocketKey) ?? 0) + position.totalValuationTargetCents
      );
    }
    const totalValueCents = [...valuesByPocket.values()].reduce((sum, value) => sum + value, 0);
    if (totalValueCents <= 0) return [];
    return [
      {
        date,
        weights: Object.fromEntries(
          [...valuesByPocket].map(([pocketKey, valueCents]) => [
            pocketKey,
            (valueCents / totalValueCents) * 100,
          ])
        ),
      },
    ];
  });
}
