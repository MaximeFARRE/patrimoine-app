import type { Price } from '@/lib/domain/portfolio';
import { computePortfolioAnalytics } from '@/lib/domain/portfolio-analytics';
import {
  POCKET_BENCHMARKS,
  type ExposureProfile,
  type PocketKey,
} from '@/lib/domain/portfolio-transparency';

import type { PortfolioPageData } from './queries';
import { buildPocketContributingAssets } from './pocket-contributing-assets';
import type { PocketPerformance } from './transparency-types';

export interface BenchmarkPrice extends Omit<Price, 'assetId'> {
  benchmarkKey: string;
}

export function buildPocketPerformances(
  data: PortfolioPageData,
  profiles: ExposureProfile[],
  benchmarkPrices: BenchmarkPrice[]
): PocketPerformance[] {
  const profileMap = new Map(profiles.map((profile) => [profile.assetId, profile]));
  const valueByAsset = new Map<number, number>();
  for (const position of data.summary.positions) {
    if (position.quantity <= 0 || position.totalValuationTargetCents === null) continue;
    valueByAsset.set(
      position.assetId,
      (valueByAsset.get(position.assetId) ?? 0) + position.totalValuationTargetCents
    );
  }

  const activePockets = new Set<PocketKey>();
  for (const assetId of valueByAsset.keys()) {
    const pocket = profileMap.get(assetId)?.pocketKey;
    if (pocket) activePockets.add(pocket);
  }

  return [...activePockets]
    .map((pocketKey) =>
      buildPocketPerformance(pocketKey, data, profiles, valueByAsset, benchmarkPrices)
    )
    .sort((a, b) => b.valueCents - a.valueCents);
}

function buildPocketPerformance(
  pocketKey: PocketKey,
  data: PortfolioPageData,
  profiles: ExposureProfile[],
  valueByAsset: Map<number, number>,
  benchmarkPrices: BenchmarkPrice[]
): PocketPerformance {
  const config = POCKET_BENCHMARKS[pocketKey];
  const profileMap = new Map(profiles.map((profile) => [profile.assetId, profile]));
  const activeAssetIds = new Set(
    profiles
      .filter((profile) => profile.pocketKey === pocketKey && valueByAsset.has(profile.assetId))
      .map((profile) => profile.assetId)
  );
  const assetIds = new Set(
    data.transactions
      .filter(
        (transaction) =>
          transaction.assetId !== null &&
          profileMap.get(transaction.assetId)?.pocketKey === pocketKey
      )
      .map((transaction) => transaction.assetId!)
  );
  for (const assetId of activeAssetIds) assetIds.add(assetId);
  const assets = data.assets.filter((asset) => assetIds.has(asset.id));
  const transactions = data.transactions.filter((transaction) =>
    transaction.assetId === null ? false : assetIds.has(transaction.assetId)
  );
  const benchmarkId = -100;
  const analytics = computePortfolioAnalytics(
    transactions,
    [
      ...assets,
      {
        id: benchmarkId,
        symbol: 'MSCI_WORLD',
        name: config.benchmarkLabel,
        assetType: 'benchmark',
        currency: 'EUR',
      },
    ],
    [
      ...data.prices.filter((price) => assetIds.has(price.assetId)),
      ...benchmarkPrices
        .filter((price) => price.benchmarkKey === config.benchmarkKey)
        .map((price) => ({ ...price, assetId: benchmarkId })),
    ],
    data.fxRates,
    'EUR',
    undefined,
    data.splits.filter((split) => assetIds.has(split.assetId))
  );

  return {
    pocketKey,
    label: config.label,
    benchmarkKey: config.benchmarkKey,
    benchmarkLabel: config.benchmarkLabel,
    valueCents: [...assetIds].reduce((sum, assetId) => sum + (valueByAsset.get(assetId) ?? 0), 0),
    assetCount: activeAssetIds.size,
    twrFromOrigin: analytics.perfFromOrigin,
    twr12Months: analytics.perf12Months,
    benchmarkFromOrigin: analytics.benchmarkPerfFromOrigin,
    benchmark12Months: analytics.benchmarkPerf12Months,
    chartPoints: analytics.monthlyValuations.map((point) => ({
      date: point.date,
      portfolioIndex: point.portfolioIndex,
      benchmarkIndex: point.benchmarkIndex,
    })),
    contributingAssets: buildPocketContributingAssets({
      assets,
      transactions,
      activeAssetIds,
      valueByAsset,
      pocketValueCents: [...activeAssetIds].reduce(
        (sum, assetId) => sum + (valueByAsset.get(assetId) ?? 0),
        0
      ),
    }),
  };
}
