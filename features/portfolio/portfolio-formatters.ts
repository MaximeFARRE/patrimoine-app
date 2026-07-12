import { getAssetDisplayLabel } from '@/lib/domain/portfolio';

export function formatCurrency(cents: number, currency: string): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatQuantity(qty: number, assetType: string): string {
  const isStockOrEtf = assetType === 'action' || assetType === 'etf';
  const maxDecimals = isStockOrEtf ? 4 : 6;

  return new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(qty);
}

export function formatAssetOptionLabel(asset: {
  symbol: string;
  name: string;
  currency: string;
}): string {
  const label = getAssetDisplayLabel(asset);

  return `${label} (${asset.currency})`;
}

export function formatPortfolioTransactionLabel(tx: {
  label: string;
  assetSymbol: string;
  assetName: string;
}): string {
  const displayLabel = getAssetDisplayLabel({
    symbol: tx.assetSymbol,
    name: tx.assetName,
  });

  return tx.assetSymbol === displayLabel
    ? tx.label
    : tx.label.split(tx.assetSymbol).join(displayLabel);
}
