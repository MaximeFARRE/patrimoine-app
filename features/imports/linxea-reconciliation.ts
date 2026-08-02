import type { LinxeaDocument, LinxeaNormalizedTransaction } from './linxea-import-types';

export function verifyLinxeaPositions(
  document: LinxeaDocument,
  transactions: LinxeaNormalizedTransaction[]
): void {
  for (const position of document.positions) {
    const quantity = transactions
      .filter((item) => item.symbol === position.symbol)
      .reduce((sum, item) => {
        if (item.transactionType === 'ACHAT') return sum + (item.quantity ?? 0);
        if (item.transactionType === 'VENTE') return sum - (item.quantity ?? 0);
        return sum;
      }, 0);

    if (Math.abs(quantity - position.quantity) > 0.00001) {
      throw new Error(`Quantité incohérente pour le support ${position.name}.`);
    }
  }
}
