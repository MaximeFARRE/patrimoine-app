import type Database from 'better-sqlite3';

import { normalizeSharingLabel } from './label';
import { getMatchingTransactions, getTransactionForSharing } from './rule-matching';
import { shareTransactionWithDb } from './transactions';

export function createSharingRuleWithDb(
  db: Database.Database,
  input: {
    transactionId: number;
    name: string;
    payerPersonId: number;
    counterpartyPersonId: number;
    counterpartyPct: number;
    linkedCreditAccountId?: number | null;
    backfill?: boolean;
  }
): { ruleId: number; matchedHistoryCount: number } {
  const transaction = getTransactionForSharing(db, input.transactionId);
  if (!transaction) throw new Error('Transaction introuvable.');
  const signature = normalizeSharingLabel(transaction.label);
  if (!signature) throw new Error('Le libellé ne permet pas de créer une règle fiable.');

  const result = db
    .prepare(
      `
      INSERT INTO transaction_sharing_rules(
        name, account_id, direction, label_signature, payer_person_id,
        counterparty_person_id, counterparty_pct, linked_credit_account_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(account_id, direction, label_signature) DO UPDATE SET
        name = excluded.name,
        payer_person_id = excluded.payer_person_id,
        counterparty_person_id = excluded.counterparty_person_id,
        counterparty_pct = excluded.counterparty_pct,
        linked_credit_account_id = excluded.linked_credit_account_id,
        is_active = 1
      RETURNING id
      `
    )
    .get(
      input.name.trim() || transaction.label,
      transaction.account_id,
      transaction.direction,
      signature,
      input.payerPersonId,
      input.counterpartyPersonId,
      input.counterpartyPct,
      input.linkedCreditAccountId ?? null
    ) as { id: number };

  shareTransactionWithDb(db, {
    transactionId: transaction.id,
    payerPersonId: input.payerPersonId,
    counterpartyPersonId: input.counterpartyPersonId,
    counterpartyPct: input.counterpartyPct,
    source: 'rule',
    ruleId: result.id,
  });

  const candidates = getMatchingTransactions(
    db,
    transaction.account_id,
    transaction.direction,
    signature
  );
  const matchedHistoryCount = candidates.filter(
    (candidate) => candidate.id !== transaction.id
  ).length;
  if (input.backfill) {
    for (const candidate of candidates) {
      const existing = db
        .prepare('SELECT allocation_source FROM shared_transactions WHERE transaction_id = ?')
        .get(candidate.id) as { allocation_source: 'manual' | 'rule' } | undefined;
      if (existing?.allocation_source === 'manual') continue;
      shareTransactionWithDb(db, {
        transactionId: candidate.id,
        payerPersonId: input.payerPersonId,
        counterpartyPersonId: input.counterpartyPersonId,
        counterpartyPct: input.counterpartyPct,
        source: 'rule',
        ruleId: result.id,
      });
    }
  }

  return { ruleId: result.id, matchedHistoryCount };
}
