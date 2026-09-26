import { getFxRate, type Asset, type FxRate, type PortfolioTransaction } from './portfolio';

export function getTransactionCashFlowCents(
  transaction: PortfolioTransaction,
  asset: Asset | undefined,
  fxRates: FxRate[],
  targetCurrency: string
): number | null {
  if (!asset || transaction.transactionType === null) return null;
  if (transaction.label.startsWith('Ajustement quantité Trade Republic -')) return null;
  if (transaction.category === 'Frais de gestion assurance-vie') return null;

  const rate = getFxRate(fxRates, asset.currency, targetCurrency, transaction.bookedAt);
  if (rate === null) return null;

  const quantity = transaction.quantity || 0;
  const unitPriceCents = transaction.unitPriceCents || 0;
  if (transaction.transactionType === 'ACHAT') {
    return Math.round((quantity * unitPriceCents + transaction.feesCents) * rate);
  }
  if (transaction.transactionType === 'VENTE') {
    return -Math.round((quantity * unitPriceCents - transaction.feesCents) * rate);
  }
  return 0;
}

export function getDayDifference(startDate: string, endDate: string): number {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  return Math.max(0, Math.round((end - start) / 86_400_000));
}
