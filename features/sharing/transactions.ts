import type Database from 'better-sqlite3';

import { calculateCounterpartyShareCents } from './label';

export type SharedTransactionDetails = {
  transactionId: number;
  payerPersonId: number;
  counterpartyPersonId: number;
  counterpartyPct: number;
  counterpartyShareCents: number;
  allocationSource: 'manual' | 'rule';
  ruleId: number | null;
};

export function shareTransactionWithDb(
  db: Database.Database,
  input: {
    transactionId: number;
    payerPersonId: number;
    counterpartyPersonId: number;
    counterpartyPct: number;
    source?: 'manual' | 'rule';
    ruleId?: number | null;
  }
): void {
  if (input.payerPersonId === input.counterpartyPersonId) {
    throw new Error('Le payeur et l’autre personne doivent être différents.');
  }
  if (input.counterpartyPct <= 0 || input.counterpartyPct >= 100) {
    throw new Error('La part de l’autre personne doit être comprise entre 0 et 100 %.');
  }
  if (!db.prepare('SELECT 1 FROM transactions WHERE id = ?').get(input.transactionId)) {
    throw new Error('Transaction introuvable.');
  }

  db.prepare(
    `
    INSERT INTO shared_transactions(
      transaction_id, payer_person_id, counterparty_person_id, counterparty_pct,
      allocation_source, rule_id
    ) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(transaction_id) DO UPDATE SET
      payer_person_id = excluded.payer_person_id,
      counterparty_person_id = excluded.counterparty_person_id,
      counterparty_pct = excluded.counterparty_pct,
      allocation_source = excluded.allocation_source,
      rule_id = excluded.rule_id
    `
  ).run(
    input.transactionId,
    input.payerPersonId,
    input.counterpartyPersonId,
    input.counterpartyPct,
    input.source ?? 'manual',
    input.ruleId ?? null
  );
}

export function getSharedTransactionWithDb(
  db: Database.Database,
  transactionId: number
): SharedTransactionDetails | null {
  const row = db
    .prepare(
      `
      SELECT shared_transactions.*, transactions.amount_cents
      FROM shared_transactions
      JOIN transactions ON transactions.id = shared_transactions.transaction_id
      WHERE shared_transactions.transaction_id = ?
      `
    )
    .get(transactionId) as
    | {
        transaction_id: number;
        payer_person_id: number;
        counterparty_person_id: number;
        counterparty_pct: number;
        allocation_source: 'manual' | 'rule';
        rule_id: number | null;
        amount_cents: number;
      }
    | undefined;
  if (!row) return null;

  return {
    transactionId: row.transaction_id,
    payerPersonId: row.payer_person_id,
    counterpartyPersonId: row.counterparty_person_id,
    counterpartyPct: row.counterparty_pct,
    counterpartyShareCents: calculateCounterpartyShareCents(row.amount_cents, row.counterparty_pct),
    allocationSource: row.allocation_source,
    ruleId: row.rule_id,
  };
}
