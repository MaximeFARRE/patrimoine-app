export type TrPreviewResponse = {
  parsed: number;
  skipped: number;
  skippedReasons: Record<string, number>;
  autoCreatedAssets: Array<{ rawIdentifier: string; name: string; currency: string }>;
  unknownAssets: Array<{ rawIdentifier: string; name: string }>;
  sample: Array<{
    date: string;
    type: 'ACHAT' | 'VENTE' | 'DIVIDENDE' | 'CASH_IN' | 'CASH_OUT' | 'INTERET';
    rawIdentifier: string | null;
    name: string;
    quantity: number;
    unitPriceCents: number;
    amountCents: number;
    resolvedAssetSymbol: string | null;
    willCreateAsset: boolean;
  }>;
  accounts: Array<{
    accountName: string;
    currency: string;
    currentCashCents: number;
    netCashChangeCents: number;
    projectedCashCents: number;
    currentAssetsValuationCents: number;
    projectedAssetsValuationCents: number;
    projectedTotalValuationCents: number;
  }>;
  positions: Array<{
    accountName: string;
    rawIdentifier: string;
    rawName: string;
    symbol: string;
    name: string;
    currency: string;
    currentQuantity: number;
    netQuantityChange: number;
    projectedQuantity: number;
    latestPriceCents: number;
    priceCurrency: string;
    projectedValuationCents: number;
    isMapped: boolean;
    mappedAssetId: number | null;
    mappedAssetSymbol: string | null;
    willCreateAsset: boolean;
  }>;
  transactions: Array<{
    date: string;
    type: 'ACHAT' | 'VENTE' | 'DIVIDENDE' | 'CASH_IN' | 'CASH_OUT' | 'INTERET';
    accountName: string;
    name: string;
    rawIdentifier: string | null;
    quantity: number;
    unitPriceCents: number;
    amountCents: number;
    feesCents: number;
    isDuplicate: boolean;
    resolvedAssetSymbol: string | null;
    willCreateAsset: boolean;
  }>;
  error?: string;
};

export type TrImportResponse = TrPreviewResponse & {
  batchId: number;
  inserted: number;
  duplicates: number;
  message?: string;
};

export type TrAssetOption = {
  id: number;
  symbol: string;
  name: string;
};

export type TrApiPayload = {
  success?: boolean;
  reason?:
    | 'credentials_required'
    | 'session_expired'
    | 'waf_required'
    | 'two_factor_failed'
    | 'pytr_missing'
    | 'sync_failed'
    | 'bridge_failed';
  error?: string;
};

export type TrCustomAssets = Record<string, { symbol: string; name: string; currency: string }>;
export type TrAssetMappings = Record<string, number>;
