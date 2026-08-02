import type Database from 'better-sqlite3';

import { normalizeSharingLabel } from './label';
import { shareTransactionWithDb } from './transactions';

export type TransactionForSharing = {
  id: number;
  account_id: number;
  person_id: number;
  booked_at: string;
  label: string;
  direction: 'inflow' | 'outflow';
  amount_cents: number;
};

type SharingRuleRow = {
  id: number;
  label_signature: string;
  payer_person_id: number;
  counterparty_person_id: number;
  counterparty_pct: number;
};

export function getTransactionForSharing(
  db: Database.Database,
  transactionId: number
): TransactionForSharing | undefined {
  return db.prepare('SELECT * FROM transactions WHERE id = ?').get(transactionId) as
    | TransactionForSharing
    | undefined;
}

export function getMatchingTransactions(
  db: Database.Database,
  accountId: number,
  direction: 'inflow' | 'outflow',
  signature: string
): TransactionForSharing[] {
  return (
    db
      .prepare('SELECT * FROM transactions WHERE account_id = ? AND direction = ? ORDER BY id')
      .all(accountId, direction) as TransactionForSharing[]
  ).filter((transaction) => normalizeSharingLabel(transaction.label) === signature);
}

export function countMatchingHistoryWithDb(db: Database.Database, transactionId: number): number {
  const transaction = getTransactionForSharing(db, transactionId);
  if (!transaction) return 0;
  return Math.max(
    getMatchingTransactions(
      db,
      transaction.account_id,
      transaction.direction,
      normalizeSharingLabel(transaction.label)
    ).length - 1,
    0
  );
}

export function applySharingRulesToTransactionWithDb(
  db: Database.Database,
  transactionId: number
): boolean {
  if (db.prepare('SELECT 1 FROM shared_transactions WHERE transaction_id = ?').get(transactionId)) {
    return false;
  }
  const transaction = getTransactionForSharing(db, transactionId);
  if (!transaction) return false;
  const signature = normalizeSharingLabel(transaction.label);
  const rules = db
    .prepare(
      `
      SELECT * FROM transaction_sharing_rules
      WHERE account_id = ? AND direction = ? AND is_active = 1
      ORDER BY id
      `
    )
    .all(transaction.account_id, transaction.direction) as SharingRuleRow[];
  const rule = rules.find((candidate) => candidate.label_signature === signature);
  if (!rule) return false;

  shareTransactionWithDb(db, {
    transactionId,
    payerPersonId: rule.payer_person_id,
    counterpartyPersonId: rule.counterparty_person_id,
    counterpartyPct: rule.counterparty_pct,
    source: 'rule',
    ruleId: rule.id,
  });
  return true;
}
