import type { Asset } from '@/lib/domain/portfolio';
import type { ExposureProfile, PocketKey } from '@/lib/domain/portfolio-transparency';
import type { TransparencyAnalysis } from '@/lib/domain/portfolio-transparency-types';

export interface PocketPerformance {
  pocketKey: PocketKey;
  label: string;
  benchmarkKey: string;
  benchmarkLabel: string;
  valueCents: number;
  assetCount: number;
  twrFromOrigin: number | null;
  twr12Months: number | null;
  benchmarkFromOrigin: number | null;
  benchmark12Months: number | null;
  chartPoints: Array<{
    date: string;
    portfolioIndex: number | null;
    benchmarkIndex: number | null;
  }>;
  contributingAssets: PocketContributingAsset[];
}

export interface PocketContributingAsset {
  assetId: number;
  symbol: string;
  name: string;
  entryDate: string;
  exitDate: string | null;
  isActive: boolean;
  currentValueCents: number;
  currentWeightPercent: number;
}

export interface PocketWeightHistoryPoint {
  date: string;
  weights: Record<string, number>;
}

export interface EditableExposureAsset extends Asset {
  profile: ExposureProfile;
  holdingCount: number;
  priceSources: string[];
}

export interface PortfolioTransparencyData {
  analysis: TransparencyAnalysis;
  pockets: PocketPerformance[];
  pocketWeightHistory: PocketWeightHistoryPoint[];
  assets: EditableExposureAsset[];
  lastHoldingsSync: string | null;
  provenance: {
    locallyInferredAssets: number;
    manuallyClassifiedAssets: number;
    yahooLookThroughAssets: number;
    yahooLookThroughLines: number;
    yahooBenchmarkSeries: number;
  };
}
