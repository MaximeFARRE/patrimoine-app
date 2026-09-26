import { getDb } from '@/lib/db/client';
import { computeTransparencyAnalysis } from '@/lib/domain/portfolio-transparency-analysis';
import type { TransparencyPosition } from '@/lib/domain/portfolio-transparency-types';
import type { DataScope } from '@/lib/domain/scope';

import { buildPocketPerformances, type BenchmarkPrice } from './pocket-performance';
import { buildPocketWeightHistory } from './pocket-weight-history';
import { getPortfolioPageData } from './queries';
import {
  ensureExposureProfiles,
  getExposureProfiles,
  getUnderlyingHoldings,
} from './transparency-repository';
import type { PortfolioTransparencyData } from './transparency-types';

export function getPortfolioTransparencyData(
  scope: DataScope = { type: 'family' }
): PortfolioTransparencyData {
  const portfolio = getPortfolioPageData(scope);
  const db = getDb();
  ensureExposureProfiles(db, portfolio.assets);
  const profiles = getExposureProfiles(db);
  const holdings = getUnderlyingHoldings(db);
  const assetMap = new Map(portfolio.assets.map((asset) => [asset.id, asset]));
  const positionMap = new Map<number, TransparencyPosition>();
  for (const position of portfolio.summary.positions) {
    if (position.quantity <= 0 || position.totalValuationTargetCents === null) continue;
    const asset = assetMap.get(position.assetId);
    const current = positionMap.get(position.assetId);
    positionMap.set(position.assetId, {
      assetId: position.assetId,
      symbol: asset?.marketSymbol ?? position.symbol,
      name: position.name,
      valuationCents: (current?.valuationCents ?? 0) + position.totalValuationTargetCents,
    });
  }
  const positions = [...positionMap.values()];
  const activeAssetIds = new Set(positions.map((position) => position.assetId));
  const holdingCounts = new Map<number, number>();
  for (const holding of holdings) {
    holdingCounts.set(holding.assetId, (holdingCounts.get(holding.assetId) ?? 0) + 1);
  }
  const priceSourceRows = db
    .prepare(
      `SELECT asset_id AS assetId, GROUP_CONCAT(DISTINCT source) AS sources
       FROM prices GROUP BY asset_id`
    )
    .all() as Array<{ assetId: number; sources: string }>;
  const priceSources = new Map(priceSourceRows.map((row) => [row.assetId, row.sources.split(',')]));
  const profileMap = new Map(profiles.map((profile) => [profile.assetId, profile]));
  const benchmarkPrices = db
    .prepare(
      `SELECT benchmark_key AS benchmarkKey, date, price_cents AS priceCents, currency
       FROM benchmark_prices ORDER BY date`
    )
    .all() as BenchmarkPrice[];
  const lastHoldingsSync = db
    .prepare('SELECT MAX(as_of) AS date FROM asset_underlying_holdings')
    .get() as { date: string | null };
  const activeProfiles = profiles.filter((profile) => activeAssetIds.has(profile.assetId));
  const activeHoldings = holdings.filter((holding) => activeAssetIds.has(holding.assetId));
  const benchmarkSeries = new Set(benchmarkPrices.map((price) => price.benchmarkKey));

  return {
    analysis: computeTransparencyAnalysis(positions, profiles, holdings),
    pockets: buildPocketPerformances(portfolio, profiles, benchmarkPrices),
    pocketWeightHistory: buildPocketWeightHistory({
      dates: portfolio.analytics.monthlyValuations.map((valuation) => valuation.date),
      transactions: portfolio.transactions,
      assets: portfolio.assets,
      prices: portfolio.prices,
      fxRates: portfolio.fxRates,
      splits: portfolio.splits,
      profiles,
    }),
    assets: portfolio.assets
      .filter((asset) => activeAssetIds.has(asset.id))
      .map((asset) => ({
        ...asset,
        profile: profileMap.get(asset.id)!,
        holdingCount: holdingCounts.get(asset.id) ?? 0,
        priceSources: priceSources.get(asset.id) ?? [],
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    lastHoldingsSync: lastHoldingsSync.date,
    provenance: {
      locallyInferredAssets: activeProfiles.filter((profile) => profile.source === 'automatic')
        .length,
      manuallyClassifiedAssets: activeProfiles.filter((profile) => profile.source === 'manual')
        .length,
      yahooLookThroughAssets: new Set(activeHoldings.map((holding) => holding.assetId)).size,
      yahooLookThroughLines: activeHoldings.length,
      yahooBenchmarkSeries: benchmarkSeries.size,
    },
  };
}
