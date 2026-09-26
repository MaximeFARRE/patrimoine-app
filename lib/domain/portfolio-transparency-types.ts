export interface TransparencyPosition {
  assetId: number;
  symbol: string;
  name: string;
  valuationCents: number;
}

export interface UnderlyingHolding {
  assetId: number;
  symbol: string;
  name: string;
  weightPct: number;
  sector: string | null;
  geography: string | null;
}

export interface AllocationItem {
  label: string;
  valueCents: number;
  percentage: number;
}

export interface UnderlyingExposure extends AllocationItem {
  symbol: string;
  sector: string | null;
  geography: string | null;
}

export interface TransparencyAnalysis {
  totalValueCents: number;
  classifiedPercentage: number;
  lookThroughCoveragePercentage: number;
  magnificentSevenPercentage: number;
  byAssetClass: AllocationItem[];
  byGeography: AllocationItem[];
  byStyle: AllocationItem[];
  topUnderlying: UnderlyingExposure[];
}
