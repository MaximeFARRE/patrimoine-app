'use server';

import { revalidatePath } from 'next/cache';
import { getDb } from '../../lib/db/client';
import { applySharingRulesToTransactionWithDb } from '../sharing/service';

export async function createTransactionAction(formData: FormData) {
  const accountId = Number(formData.get('accountId'));
  const bookedAt = (formData.get('bookedAt') as string)?.trim();
  const label = (formData.get('label') as string)?.trim();
  const category = (formData.get('category') as string)?.trim() || null;
  const direction = formData.get('direction') as 'inflow' | 'outflow';
  const amount = Number(formData.get('amount') || 0);
  const isExcludedFromCashflow = formData.get('excludeFromCashflow') === 'on';

  if (!accountId || !bookedAt || !label || !direction || amount <= 0) {
    throw new Error(
      'Les champs date, compte, libellé, sens et montant (supérieur à 0) sont obligatoires.'
    );
  }

  const db = getDb();

  // Get person_id from account
  const account = db.prepare('SELECT person_id FROM accounts WHERE id = ?').get(accountId) as
    | { person_id: number }
    | undefined;
  if (!account) {
    throw new Error('Compte introuvable.');
  }

  const amountCents = Math.round(amount * 100);

  const transaction = db
    .prepare(
      `
    INSERT INTO transactions (
      account_id, person_id, booked_at, label, category, direction, amount_cents, source,
      is_excluded_from_cashflow
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, 'manual', ?)
    `
    )
    .run(
      accountId,
      account.person_id,
      bookedAt,
      label,
      category,
      direction,
      amountCents,
      isExcludedFromCashflow ? 1 : 0
    );
  applySharingRulesToTransactionWithDb(db, Number(transaction.lastInsertRowid));

  revalidatePath('/transactions');
  revalidatePath('/comptes');
  revalidatePath('/');
}

export async function deleteTransactionAction(transactionId: number) {
  const db = getDb();
  db.prepare('DELETE FROM transactions WHERE id = ?').run(transactionId);

  revalidatePath('/transactions');
  revalidatePath('/comptes');
  revalidatePath('/');
}

export async function updateTransactionAction(transactionId: number, formData: FormData) {
  const accountId = Number(formData.get('accountId'));
  const bookedAt = (formData.get('bookedAt') as string)?.trim();
  const label = (formData.get('label') as string)?.trim();
  const category = (formData.get('category') as string)?.trim() || null;
  const direction = formData.get('direction') as 'inflow' | 'outflow';
  const amount = Number(formData.get('amount') || 0);
  const isExcludedFromCashflow = formData.get('excludeFromCashflow') === 'on';

  if (!accountId || !bookedAt || !label || !direction || amount <= 0) {
    throw new Error(
      'Les champs date, compte, libellé, sens et montant (supérieur à 0) sont obligatoires.'
    );
  }

  const db = getDb();

  // Get person_id from account
  const account = db.prepare('SELECT person_id FROM accounts WHERE id = ?').get(accountId) as
    | { person_id: number }
    | undefined;
  if (!account) {
    throw new Error('Compte introuvable.');
  }

  const amountCents = Math.round(amount * 100);

  db.prepare(
    `
    UPDATE transactions
    SET account_id = ?, person_id = ?, booked_at = ?, label = ?, category = ?, direction = ?,
        amount_cents = ?, is_excluded_from_cashflow = ?,
        is_internal_transfer = CASE WHEN ? = 1 THEN is_internal_transfer ELSE 0 END,
        transfer_group_id = CASE WHEN ? = 1 THEN transfer_group_id ELSE NULL END
    WHERE id = ?
    `
  ).run(
    accountId,
    account.person_id,
    bookedAt,
    label,
    category,
    direction,
    amountCents,
    isExcludedFromCashflow ? 1 : 0,
    isExcludedFromCashflow ? 1 : 0,
    isExcludedFromCashflow ? 1 : 0,
    transactionId
  );
  applySharingRulesToTransactionWithDb(db, transactionId);

  revalidatePath('/transactions');
  revalidatePath('/comptes');
  revalidatePath(`/comptes/${accountId}`);
  revalidatePath('/flux');
  revalidatePath('/');
  revalidatePath('/projections');
}
