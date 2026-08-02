'use server';

import { revalidatePath } from 'next/cache';

import { getDb } from '../../lib/db/client';
import {
  addInterPersonEntryWithDb,
  countMatchingHistoryWithDb,
  createSharingRuleWithDb,
  saveAccountOwnershipsWithDb,
  shareTransactionWithDb,
} from './service';

export async function previewSharingRuleAction(transactionId: number) {
  return { matchedHistoryCount: countMatchingHistoryWithDb(getDb(), transactionId) };
}

export async function saveSharingPairAction(personAId: number, personBId: number) {
  if (personAId === personBId) throw new Error('Sélectionne deux personnes différentes.');
  const db = getDb();
  const count = db
    .prepare('SELECT COUNT(*) AS count FROM persons WHERE id IN (?, ?)')
    .get(personAId, personBId) as { count: number };
  if (count.count !== 2) throw new Error('Personne introuvable.');
  db.prepare(
    `INSERT INTO sharing_settings(id, person_a_id, person_b_id) VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET person_a_id = excluded.person_a_id, person_b_id = excluded.person_b_id`
  ).run(personAId, personBId);
  revalidateSharingPaths();
}

export async function saveAccountOwnershipsAction(
  accountId: number,
  ownerships: Array<{ personId: number; ownershipPct: number }>
) {
  saveAccountOwnershipsWithDb(getDb(), accountId, ownerships);
  revalidateSharingPaths(accountId);
}

export async function shareTransactionAction(input: {
  transactionId: number;
  payerPersonId: number;
  counterpartyPersonId: number;
  counterpartyPct: number;
}) {
  shareTransactionWithDb(getDb(), { ...input, source: 'manual' });
  revalidateSharingPaths();
}

export async function removeTransactionSharingAction(transactionId: number) {
  getDb().prepare('DELETE FROM shared_transactions WHERE transaction_id = ?').run(transactionId);
  revalidateSharingPaths();
}

export async function createSharingRuleAction(input: {
  transactionId: number;
  name: string;
  payerPersonId: number;
  counterpartyPersonId: number;
  counterpartyPct: number;
  linkedCreditAccountId?: number | null;
  backfill: boolean;
}) {
  const result = createSharingRuleWithDb(getDb(), input);
  revalidateSharingPaths();
  return result;
}

export async function setSharingRuleActiveAction(ruleId: number, active: boolean) {
  getDb()
    .prepare('UPDATE transaction_sharing_rules SET is_active = ? WHERE id = ?')
    .run(active ? 1 : 0, ruleId);
  revalidateSharingPaths();
}

export async function addInterPersonAdjustmentAction(input: {
  entryDate: string;
  creditorPersonId: number;
  debtorPersonId: number;
  amountCents: number;
  note?: string | null;
}) {
  addInterPersonEntryWithDb(getDb(), { ...input, entryType: 'adjustment' });
  revalidateSharingPaths();
}

export async function markTransactionAsSettlementAction(input: {
  transactionId: number;
  creditorPersonId: number;
  debtorPersonId: number;
}) {
  const db = getDb();
  const transaction = db
    .prepare(
      'SELECT booked_at, amount_cents, transfer_group_id, label FROM transactions WHERE id = ?'
    )
    .get(input.transactionId) as
    | {
        booked_at: string;
        amount_cents: number;
        transfer_group_id: string | null;
        label: string;
      }
    | undefined;
  if (!transaction) throw new Error('Transaction introuvable.');

  const save = db.transaction(() => {
    addInterPersonEntryWithDb(db, {
      entryDate: transaction.booked_at,
      creditorPersonId: input.creditorPersonId,
      debtorPersonId: input.debtorPersonId,
      amountCents: transaction.amount_cents,
      entryType: 'settlement',
      transactionId: input.transactionId,
      transferGroupId: transaction.transfer_group_id,
      note: transaction.label,
    });
    if (transaction.transfer_group_id) {
      db.prepare(
        'UPDATE transactions SET is_excluded_from_cashflow = 1 WHERE transfer_group_id = ?'
      ).run(transaction.transfer_group_id);
    } else {
      db.prepare('UPDATE transactions SET is_excluded_from_cashflow = 1 WHERE id = ?').run(
        input.transactionId
      );
    }
  });
  save();
  revalidateSharingPaths();
}

function revalidateSharingPaths(accountId?: number): void {
  revalidatePath('/comptes');
  if (accountId) revalidatePath(`/comptes/${accountId}`);
  revalidatePath('/transactions');
  revalidatePath('/flux');
  revalidatePath('/projections');
  revalidatePath('/');
}
