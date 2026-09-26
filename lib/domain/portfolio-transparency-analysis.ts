import type { ExposureProfile } from './portfolio-transparency';
import type {
  AllocationItem,
  TransparencyAnalysis,
  TransparencyPosition,
  UnderlyingExposure,
  UnderlyingHolding,
} from './portfolio-transparency-types';

const MAGNIFICENT_SEVEN = new Set([
  'AAPL',
  'AMZN',
  'GOOGL',
  'GOOG',
  'META',
  'MSFT',
  'NVDA',
  'TSLA',
]);

function allocations(
  positions: TransparencyPosition[],
  profiles: Map<number, ExposureProfile>,
  field: 'assetClass' | 'geography' | 'style',
  total: number
): AllocationItem[] {
  const values = new Map<string, number>();
  for (const position of positions) {
    const label = profiles.get(position.assetId)?.[field];
    if (!label) continue;
    values.set(label, (values.get(label) ?? 0) + position.valuationCents);
  }
  return [...values.entries()]
    .map(([label, valueCents]) => ({
      label,
      valueCents,
      percentage: total > 0 ? valueCents / total : 0,
    }))
    .sort((a, b) => b.valueCents - a.valueCents);
}

export function computeTransparencyAnalysis(
  positions: TransparencyPosition[],
  profiles: ExposureProfile[],
  holdings: UnderlyingHolding[]
): TransparencyAnalysis {
  const activePositions = positions.filter((position) => position.valuationCents > 0);
  const totalValueCents = activePositions.reduce(
    (sum, position) => sum + position.valuationCents,
    0
  );
  const profileMap = new Map(profiles.map((profile) => [profile.assetId, profile]));
  const holdingsByAsset = new Map<number, UnderlyingHolding[]>();
  for (const holding of holdings) {
    const list = holdingsByAsset.get(holding.assetId) ?? [];
    list.push(holding);
    holdingsByAsset.set(holding.assetId, list);
  }

  let classifiedValue = 0;
  let coveredValue = 0;
  const underlying = new Map<string, Omit<UnderlyingExposure, 'percentage'>>();
  for (const position of activePositions) {
    const profile = profileMap.get(position.assetId);
    if (profile) classifiedValue += position.valuationCents;
    const assetHoldings = holdingsByAsset.get(position.assetId) ?? [];
    if (profile?.transparencyMode === 'direct') {
      coveredValue += position.valuationCents;
      mergeUnderlying(
        underlying,
        position.symbol,
        position.name,
        position.valuationCents,
        null,
        profile.geography
      );
      continue;
    }
    for (const holding of assetHoldings) {
      const exposedValue = position.valuationCents * (holding.weightPct / 100);
      coveredValue += exposedValue;
      mergeUnderlying(
        underlying,
        holding.symbol,
        holding.name,
        exposedValue,
        holding.sector,
        holding.geography
      );
    }
  }

  const topUnderlying = [...underlying.values()]
    .map((item) => ({
      ...item,
      percentage: totalValueCents > 0 ? item.valueCents / totalValueCents : 0,
    }))
    .sort((a, b) => b.valueCents - a.valueCents);
  const magnificentSevenValue = topUnderlying
    .filter((item) => MAGNIFICENT_SEVEN.has(item.symbol.toUpperCase()))
    .reduce((sum, item) => sum + item.valueCents, 0);

  return {
    totalValueCents,
    classifiedPercentage: totalValueCents > 0 ? classifiedValue / totalValueCents : 0,
    lookThroughCoveragePercentage: totalValueCents > 0 ? coveredValue / totalValueCents : 0,
    magnificentSevenPercentage: totalValueCents > 0 ? magnificentSevenValue / totalValueCents : 0,
    byAssetClass: allocations(activePositions, profileMap, 'assetClass', totalValueCents),
    byGeography: allocations(activePositions, profileMap, 'geography', totalValueCents),
    byStyle: allocations(activePositions, profileMap, 'style', totalValueCents),
    topUnderlying,
  };
}

function mergeUnderlying(
  values: Map<string, Omit<UnderlyingExposure, 'percentage'>>,
  symbol: string,
  name: string,
  valueCents: number,
  sector: string | null,
  geography: string | null
): void {
  const key = symbol.toUpperCase();
  const current = values.get(key);
  values.set(key, {
    symbol: key,
    label: current?.label ?? name,
    valueCents: (current?.valueCents ?? 0) + valueCents,
    sector: current?.sector ?? sector,
    geography: current?.geography ?? geography,
  });
}
