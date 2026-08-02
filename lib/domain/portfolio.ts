export interface Asset {
  id: number;
  symbol: string;
  name: string;
  assetType: string; // 'action' | 'etf' | 'crypto' | 'private_equity' | 'cash_equivalent' | 'autre'
  currency: string;
}

export interface Price {
  id?: number;
  assetId: number;
  date: string; // YYYY-MM-DD
  priceCents: number;
  currency: string;
}

export interface FxRate {
  id?: number;
  baseCcy: string;
  quoteCcy: string;
  asof: string; // YYYY-MM-DD
  rate: number;
}

export interface AssetSplit {
  id?: number;
  assetId: number;
  date: string; // YYYY-MM-DD
  ratio: number;
}

export interface PortfolioTransaction {
  id: number;
  accountId: number;
  personId: number;
  bookedAt: string; // YYYY-MM-DD
  label: string;
  category: string | null;
  direction: 'inflow' | 'outflow';
  amountCents: number; // Cashflow amount (e.g. in account currency, usually EUR)
  transactionType: 'ACHAT' | 'VENTE' | 'DIVIDENDE' | null;
  assetId: number | null;
  quantity: number | null;
  unitPriceCents: number | null; // in asset native currency
  feesCents: number; // in asset native currency
}

export interface Position {
  assetId: number;
  accountId: number;
  accountName?: string;
  symbol: string;
  name: string;
  assetType: string;
  currency: string;

  // Quantities & Prices
  quantity: number;
  pruNativeCents: number; // Weighted Average cost in native currency
  pruTargetCents: number; // Weighted Average cost in target currency (EUR)
  latestPriceCents: number; // Latest price in native currency
  latestPriceDate: string | null;

  // Totals in Native Currency
  totalCostNativeCents: number;
  totalValuationNativeCents: number | null;
  totalGainNativeCents: number | null;

  // Totals in Target Currency
  totalCostTargetCents: number;
  totalValuationTargetCents: number | null;
  totalGainTargetCents: number | null;

  // Performance & Decompositions
  totalGainPercent: number | null; // e.g. 0.15 for 15%
  marketGainTargetCents: number | null;
  fxGainTargetCents: number | null;

  // Dividends
  totalDividendsNativeCents: number;
  totalDividendsTargetCents: number;

  // Diagnostic flags
  isValuationCalculable: boolean;
  isPriceMissing: boolean;
  isFxMissing: boolean;
  isPriceStale: boolean;
}

export interface PortfolioSummary {
  positions: Position[];
  totalValuationCents: number; // Target currency
  totalCostCents: number; // Target currency
  totalGainCents: number; // Target currency
  totalGainPercent: number;
  marketGainCents: number; // Target currency
  fxGainCents: number; // Target currency
  totalDividendsCents: number; // Target currency
  allocationByType: { type: string; valueCents: number; percentage: number }[];
  allocationByAsset: { symbol: string; label: string; valueCents: number; percentage: number }[];
}

export function getAssetDisplayLabel(asset: { symbol: string; name: string }): string {
  return isLikelyIsin(asset.symbol) || asset.symbol.startsWith('LINXEA-')
    ? asset.name
    : asset.symbol;
}

/**
 * Retrieves the closest FX rate on or before the given date.
 * If base === quote, returns 1.0.
 */
export function getFxRate(fxRates: FxRate[], base: string, quote: string, date: string): number {
  if (base === quote) return 1.0;

  // Direct rates
  const directRates = fxRates.filter(
    (r) => r.baseCcy === base && r.quoteCcy === quote && r.asof <= date
  );
  if (directRates.length > 0) {
    directRates.sort((a, b) => b.asof.localeCompare(a.asof));
    return directRates[0].rate;
  }

  // Inverse rates
  const inverseRates = fxRates.filter(
    (r) => r.baseCcy === quote && r.quoteCcy === base && r.asof <= date
  );
  if (inverseRates.length > 0) {
    inverseRates.sort((a, b) => b.asof.localeCompare(a.asof));
    return 1 / inverseRates[0].rate;
  }

  // Fallback to any available rate for the pair
  const fallbackDirect = fxRates.find((r) => r.baseCcy === base && r.quoteCcy === quote);
  if (fallbackDirect) return fallbackDirect.rate;

  const fallbackInverse = fxRates.find((r) => r.baseCcy === quote && r.quoteCcy === base);
  if (fallbackInverse) return 1 / fallbackInverse.rate;

  return 1.0;
}

/**
 * Computes positions and aggregate summary from transaction and price data.
 */
export function computePortfolioPositions(
  transactions: PortfolioTransaction[],
  assets: Asset[],
  prices: Price[],
  fxRates: FxRate[],
  targetCurrency: string = 'EUR',
  accounts: { id: number; name: string }[] = [],
  splits: AssetSplit[] = []
): PortfolioSummary {
  // Sort transactions chronologically
  const sortedTx = [...transactions]
    .filter((tx) => tx.assetId !== null && tx.transactionType !== null)
    .sort((a, b) => {
      const cmp = a.bookedAt.localeCompare(b.bookedAt);
      if (cmp !== 0) return cmp;
      return a.id - b.id; // stable sort
    });

  const assetMap = new Map<number, Asset>();
  for (const asset of assets) {
    assetMap.set(asset.id, asset);
  }

  // Group prices by asset
  const pricesByAsset = new Map<number, Price[]>();
  for (const price of prices) {
    if (!pricesByAsset.has(price.assetId)) {
      pricesByAsset.set(price.assetId, []);
    }
    pricesByAsset.get(price.assetId)!.push(price);
  }

  // Group transactions by asset and account
  const txByAssetAndAccount = new Map<string, PortfolioTransaction[]>();
  for (const tx of sortedTx) {
    const key = `${tx.assetId}-${tx.accountId}`;
    if (!txByAssetAndAccount.has(key)) {
      txByAssetAndAccount.set(key, []);
    }
    txByAssetAndAccount.get(key)!.push(tx);
  }

  const positions: Position[] = [];
  const splitsByAsset = new Map<number, AssetSplit[]>();
  for (const split of splits) {
    if (!splitsByAsset.has(split.assetId)) {
      splitsByAsset.set(split.assetId, []);
    }
    splitsByAsset.get(split.assetId)!.push(split);
  }

  const accountMap = new Map<number, { id: number; name: string }>();
  for (const acc of accounts) {
    accountMap.set(acc.id, acc);
  }

  for (const [key, txs] of txByAssetAndAccount.entries()) {
    const [assetIdStr, accountIdStr] = key.split('-');
    const assetId = parseInt(assetIdStr, 10);
    const accountId = parseInt(accountIdStr, 10);
    const asset = assetMap.get(assetId);
    if (!asset) continue;

    const assetPrices = pricesByAsset.get(asset.id) || [];
    let latestPriceCents: number | null = null;
    let latestPriceDate: string | null = null;

    if (assetPrices.length > 0) {
      const sortedPrices = [...assetPrices].sort((a, b) => b.date.localeCompare(a.date));
      latestPriceCents = sortedPrices[0].priceCents;
      latestPriceDate = sortedPrices[0].date;
    } else {
      const achats = txs.filter((t) => t.transactionType === 'ACHAT');
      if (achats.length > 0) {
        latestPriceCents = achats[achats.length - 1].unitPriceCents || null;
      }
    }

    const assetSplits = splitsByAsset.get(asset.id) || [];
    const shouldApplySplits = shouldApplySplitAdjustments(txs, assetSplits, latestPriceCents);

    let currentQty = 0;
    let totalCostNative = 0; // cumulative cost in native asset currency (cents)
    let totalCostTarget = 0; // cumulative cost in target currency (cents)
    let totalDividendsNative = 0;
    let totalDividendsTarget = 0;

    for (const tx of txs) {
      const splitFactor = shouldApplySplits ? getSplitFactorAfterDate(assetSplits, tx.bookedAt) : 1;
      const qty = (tx.quantity || 0) * splitFactor;
      const unitPrice = splitFactor > 0 ? (tx.unitPriceCents || 0) / splitFactor : 0;
      const fees = tx.feesCents || 0;

      const rate = getFxRate(fxRates, asset.currency, targetCurrency, tx.bookedAt);

      if (tx.transactionType === 'ACHAT') {
        const costNative = qty * unitPrice + fees;
        const costTarget = costNative * rate;

        currentQty += qty;
        totalCostNative += costNative;
        totalCostTarget += costTarget;
      } else if (tx.transactionType === 'VENTE') {
        if (currentQty > 0) {
          const pruNative = totalCostNative / currentQty;
          const pruTarget = totalCostTarget / currentQty;

          currentQty = Math.max(0, currentQty - qty);

          if (currentQty === 0) {
            totalCostNative = 0;
            totalCostTarget = 0;
          } else {
            totalCostNative = currentQty * pruNative;
            totalCostTarget = currentQty * pruTarget;
          }
        }
      } else if (tx.transactionType === 'DIVIDENDE') {
        // Dividend cashflow is in the transaction's amountCents (account currency, usually target currency)
        // If amountCents is not present, we fallback to 0.
        const divTarget = tx.amountCents;
        const divNative = divTarget / rate;

        totalDividendsNative += divNative;
        totalDividendsTarget += divTarget;
      }
    }

    if (currentQty <= 0 && totalDividendsTarget <= 0) {
      continue; // No active holding and no historical dividends, skip
    }

    const isPriceMissing = latestPriceCents === null;

    const hasFxRateInDb =
      asset.currency === targetCurrency ||
      fxRates.some(
        (r) =>
          (r.baseCcy === asset.currency && r.quoteCcy === targetCurrency) ||
          (r.baseCcy === targetCurrency && r.quoteCcy === asset.currency)
      );
    const isFxMissing = asset.currency !== targetCurrency && !hasFxRateInDb;

    const expectsFrequentPrices = ['action', 'etf', 'crypto'].includes(asset.assetType);
    let isPriceStale = false;
    if (latestPriceDate && expectsFrequentPrices) {
      const today = new Date().toISOString().slice(0, 10);
      isPriceStale = daysBetween(latestPriceDate, today) > 7;
    } else if (expectsFrequentPrices) {
      isPriceStale = true; // no price date means it is stale or missing
    }

    const isValuationCalculable = !isPriceMissing && !isFxMissing;

    // Valuation calculations
    const today = new Date().toISOString().split('T')[0];
    const latestFxRate = getFxRate(
      fxRates,
      asset.currency,
      targetCurrency,
      latestPriceDate || today
    );

    const pruNative = currentQty > 0 ? Math.round(totalCostNative / currentQty) : 0;
    const pruTarget = currentQty > 0 ? Math.round(totalCostTarget / currentQty) : 0;

    let totalValuationNative: number | null = null;
    let totalValuationTarget: number | null = null;
    let totalGainNative: number | null = null;
    let totalGainTarget: number | null = null;
    let totalGainPercent: number | null = null;
    let marketGainTarget: number | null = null;
    let fxGainTarget: number | null = null;

    if (isValuationCalculable) {
      totalValuationNative = Math.round(currentQty * latestPriceCents!);
      totalValuationTarget = Math.round(totalValuationNative * latestFxRate);

      totalGainNative = totalValuationNative - Math.round(totalCostNative);
      totalGainTarget = totalValuationTarget - Math.round(totalCostTarget);
      totalGainPercent = totalCostTarget > 0 ? totalGainTarget / totalCostTarget : 0;

      marketGainTarget = Math.round(totalGainNative * latestFxRate);
      fxGainTarget = totalGainTarget - marketGainTarget;
    }

    const account = accountMap.get(accountId);
    const accountName = account ? account.name : `Compte ${accountId}`;

    positions.push({
      assetId: asset.id,
      accountId: accountId,
      accountName: accountName,
      symbol: asset.symbol,
      name: asset.name,
      assetType: asset.assetType,
      currency: asset.currency,
      quantity: currentQty,
      pruNativeCents: pruNative,
      pruTargetCents: pruTarget,
      latestPriceCents: latestPriceCents ?? 0,
      latestPriceDate,
      totalCostNativeCents: Math.round(totalCostNative),
      totalValuationNativeCents: totalValuationNative,
      totalGainNativeCents: totalGainNative,
      totalCostTargetCents: Math.round(totalCostTarget),
      totalValuationTargetCents: totalValuationTarget,
      totalGainTargetCents: totalGainTarget,
      totalGainPercent,
      marketGainTargetCents: marketGainTarget,
      fxGainTargetCents: fxGainTarget,
      totalDividendsNativeCents: Math.round(totalDividendsNative),
      totalDividendsTargetCents: Math.round(totalDividendsTarget),
      isValuationCalculable,
      isPriceMissing,
      isFxMissing,
      isPriceStale,
    });
  }

  // Filter positions to active ones for summary calculations (or include all)
  const activePositions = positions.filter((p) => p.quantity > 0);

  // Aggregates
  const totalValuationCents = activePositions.reduce(
    (sum, p) => sum + (p.totalValuationTargetCents ?? 0),
    0
  );
  const totalCostCents = activePositions.reduce((sum, p) => sum + p.totalCostTargetCents, 0);
  const totalGainCents = totalValuationCents - totalCostCents;
  const totalGainPercent = totalCostCents > 0 ? totalGainCents / totalCostCents : 0;

  const marketGainCents = activePositions.reduce(
    (sum, p) => sum + (p.marketGainTargetCents ?? 0),
    0
  );
  const fxGainCents = activePositions.reduce((sum, p) => sum + (p.fxGainTargetCents ?? 0), 0);

  const totalDividendsCents = positions.reduce((sum, p) => sum + p.totalDividendsTargetCents, 0);

  // Chart series
  const typeMap = new Map<string, number>();
  const assetValMap = new Map<number, { symbol: string; label: string; valueCents: number }>();

  for (const pos of activePositions) {
    if (pos.totalValuationTargetCents !== null) {
      typeMap.set(pos.assetType, (typeMap.get(pos.assetType) || 0) + pos.totalValuationTargetCents);
      const existing = assetValMap.get(pos.assetId);
      assetValMap.set(pos.assetId, {
        symbol: pos.symbol,
        label: getAssetDisplayLabel(pos),
        valueCents: (existing?.valueCents ?? 0) + pos.totalValuationTargetCents,
      });
    }
  }

  const allocationByType = [...typeMap.entries()]
    .map(([type, valueCents]) => ({
      type,
      valueCents,
      percentage: totalValuationCents > 0 ? valueCents / totalValuationCents : 0,
    }))
    .sort((a, b) => b.valueCents - a.valueCents);

  const allocationByAsset = [...assetValMap.values()]
    .map((asset) => ({
      symbol: asset.symbol,
      label: asset.label,
      valueCents: asset.valueCents,
      percentage: totalValuationCents > 0 ? asset.valueCents / totalValuationCents : 0,
    }))
    .sort((a, b) => b.valueCents - a.valueCents);

  return {
    positions,
    totalValuationCents,
    totalCostCents,
    totalGainCents,
    totalGainPercent,
    marketGainCents,
    fxGainCents,
    totalDividendsCents,
    allocationByType,
    allocationByAsset,
  };
}

function isLikelyIsin(value: string): boolean {
  return /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(value);
}

function daysBetween(startDate: string, endDate: string): number {
  const start = Date.parse(`${startDate.slice(0, 10)}T00:00:00.000Z`);
  const end = Date.parse(`${endDate.slice(0, 10)}T00:00:00.000Z`);

  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return 0;
  }

  return Math.floor((end - start) / 86_400_000);
}

function getSplitFactorAfterDate(splits: AssetSplit[], date: string): number {
  return splits
    .filter((split) => split.date > date)
    .reduce((factor, split) => factor * split.ratio, 1);
}

function shouldApplySplitAdjustments(
  transactions: PortfolioTransaction[],
  splits: AssetSplit[],
  latestPriceCents: number | null
): boolean {
  if (splits.length === 0 || latestPriceCents === null || latestPriceCents <= 0) {
    return false;
  }

  let quantity = 0;
  let netCostCents = 0;

  for (const tx of transactions) {
    if (tx.transactionType === 'ACHAT') {
      quantity += tx.quantity || 0;
      netCostCents += tx.amountCents;
    } else if (tx.transactionType === 'VENTE') {
      quantity -= tx.quantity || 0;
      netCostCents -= tx.amountCents;
    }
  }

  if (quantity <= 0 || netCostCents <= 0) {
    return false;
  }

  const unadjustedValuationCents = quantity * latestPriceCents;
  return unadjustedValuationCents / netCostCents < 0.5;
}
