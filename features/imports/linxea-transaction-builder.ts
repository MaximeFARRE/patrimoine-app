import { createHash } from 'node:crypto';

import type {
  LinxeaDocument,
  LinxeaNormalizedTransaction,
  LinxeaOperationLeg,
  LinxeaTransactionType,
} from './linxea-import-types';
import { verifyLinxeaPositions } from './linxea-reconciliation';

export function buildLinxeaTransactions(document: LinxeaDocument): LinxeaNormalizedTransaction[] {
  const transactions = document.operations.flatMap((operation) => {
    if (operation.type === 'CONTRIBUTION') {
      return [
        transaction(
          document,
          operation.date,
          'Versement sur le contrat',
          'Versement assurance-vie',
          'inflow',
          Math.abs(operation.grossAmountCents),
          0,
          null,
          null,
          null,
          null,
          { operation }
        ),
        ...operation.legs.map((leg) => buildTrade(document, operation.label, leg)),
      ];
    }

    if (operation.type === 'MANAGEMENT_FEE') {
      return operation.legs.map((leg) =>
        transaction(
          document,
          leg.transactionDate,
          `Frais de gestion ${leg.supportName} (${formatEuros(Math.abs(leg.amountCents))})`,
          'Frais de gestion assurance-vie',
          'outflow',
          0,
          Math.abs(leg.amountCents),
          'VENTE',
          leg.symbol,
          Math.abs(leg.quantity ?? 0),
          0,
          { operation, leg }
        )
      );
    }

    if (operation.type === 'SCPI_INCOME') {
      const scpi = document.positions.find((position) => position.symbol.startsWith('SCPI'));
      if (!scpi) {
        throw new Error('Support SCPI introuvable pour la distribution Linxea.');
      }
      return [
        transaction(
          document,
          operation.date,
          `Revenus ${scpi.name}`,
          'Revenus SCPI',
          'inflow',
          Math.abs(operation.grossAmountCents),
          0,
          'DIVIDENDE',
          scpi.symbol,
          null,
          null,
          { operation }
        ),
        ...operation.legs.map((leg) => buildTrade(document, operation.label, leg)),
      ];
    }

    return operation.legs.map((leg) => buildTrade(document, operation.label, leg));
  });

  verifyLinxeaPositions(document, transactions);
  return transactions;
}

function buildTrade(
  document: LinxeaDocument,
  operationLabel: string,
  leg: LinxeaOperationLeg
): LinxeaNormalizedTransaction {
  const isSale = leg.amountCents < 0;
  const quantity = Math.abs(leg.quantity ?? leg.amountCents / 100);
  return transaction(
    document,
    leg.transactionDate,
    `${isSale ? 'Vente' : 'Achat'} ${leg.supportName}`,
    'Arbitrage assurance-vie',
    isSale ? 'inflow' : 'outflow',
    Math.abs(leg.amountCents),
    0,
    isSale ? 'VENTE' : 'ACHAT',
    leg.symbol,
    quantity,
    leg.unitPriceCents ?? 100,
    { operationLabel, leg }
  );
}

function transaction(
  document: LinxeaDocument,
  date: string,
  label: string,
  category: string,
  direction: 'inflow' | 'outflow',
  amountCents: number,
  feesCents: number,
  transactionType: LinxeaTransactionType,
  symbol: string | null,
  quantity: number | null,
  unitPriceCents: number | null,
  raw: Record<string, unknown>
): LinxeaNormalizedTransaction {
  const identity = [document.contractNumber, date, label, amountCents, symbol, quantity].join('|');
  return {
    fingerprint: createHash('sha256').update(identity).digest('hex'),
    date,
    label,
    category,
    direction,
    amountCents,
    feesCents,
    transactionType,
    symbol,
    quantity,
    unitPriceCents,
    raw,
  };
}

function formatEuros(cents: number): string {
  return `${(cents / 100).toFixed(2).replace('.', ',')} €`;
}
