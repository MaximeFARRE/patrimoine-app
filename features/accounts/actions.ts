'use server';

import { revalidatePath } from 'next/cache';
import { getDb } from '../../lib/db/client';

export async function createAccountAction(formData: FormData) {
  const name = (formData.get('name') as string)?.trim();
  const accountType = formData.get('accountType') as string;
  const institution = (formData.get('institution') as string)?.trim();
  const openingBalance = Number(formData.get('openingBalance') || 0);
  const currency = ((formData.get('currency') as string) || 'EUR').trim().toUpperCase();
  const requestedPersonId = Number(formData.get('personId') || 0);

  const cashBalanceInput = formData.get('cashBalance') as string | null;
  const cashBalanceCents =
    cashBalanceInput !== null && cashBalanceInput !== '' && !isNaN(Number(cashBalanceInput))
      ? Math.round(Number(cashBalanceInput) * 100)
      : null;

  const interestRateInput = formData.get('interestRateAnnual') as string | null;
  const interestRateAnnual =
    interestRateInput !== null && interestRateInput !== '' && !isNaN(Number(interestRateInput))
      ? Number(interestRateInput)
      : null;

  if (!name || !accountType) {
    throw new Error('Le nom et le type de compte sont obligatoires.');
  }

  const db = getDb();

  let person = (
    requestedPersonId > 0
      ? db.prepare('SELECT id FROM persons WHERE id = ?').get(requestedPersonId)
      : db.prepare('SELECT id FROM persons ORDER BY id LIMIT 1').get()
  ) as { id: number } | undefined;
  if (!person) {
    const result = db.prepare('INSERT INTO persons (display_name) VALUES (?)').run('Famille');
    person = { id: Number(result.lastInsertRowid) };
  }

  const openingBalanceCents = Math.round(openingBalance * 100);

  db.prepare(
    `
    INSERT INTO accounts (person_id, name, account_type, currency, institution, opening_balance_cents, cash_balance_cents, interest_rate_annual)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `
  ).run(
    person.id,
    name,
    accountType,
    currency,
    institution || null,
    openingBalanceCents,
    cashBalanceCents,
    interestRateAnnual
  );

  revalidatePath('/comptes');
  revalidatePath('/');
}

export async function deleteAccountAction(accountId: number) {
  const db = getDb();
  db.prepare('DELETE FROM accounts WHERE id = ?').run(accountId);

  revalidatePath('/comptes');
  revalidatePath('/transactions');
  revalidatePath('/');
}

export async function updateAccountAction(accountId: number, formData: FormData) {
  const name = (formData.get('name') as string)?.trim();
  const accountType = formData.get('accountType') as string;
  const institution = (formData.get('institution') as string)?.trim();
  const openingBalance = Number(formData.get('openingBalance') || 0);
  const currency = ((formData.get('currency') as string) || 'EUR').trim().toUpperCase();

  const cashBalanceInput = formData.get('cashBalance') as string | null;
  const cashBalanceCents =
    cashBalanceInput !== null && cashBalanceInput !== '' && !isNaN(Number(cashBalanceInput))
      ? Math.round(Number(cashBalanceInput) * 100)
      : null;

  const interestRateInput = formData.get('interestRateAnnual') as string | null;
  const interestRateAnnual =
    interestRateInput !== null && interestRateInput !== '' && !isNaN(Number(interestRateInput))
      ? Number(interestRateInput)
      : null;

  if (!name || !accountType) {
    throw new Error('Le nom et le type de compte sont obligatoires.');
  }

  const db = getDb();
  const openingBalanceCents = Math.round(openingBalance * 100);

  db.prepare(
    `
    UPDATE accounts
    SET name = ?, account_type = ?, institution = ?, currency = ?, opening_balance_cents = ?, cash_balance_cents = ?, interest_rate_annual = ?
    WHERE id = ?
    `
  ).run(
    name,
    accountType,
    institution || null,
    currency,
    openingBalanceCents,
    cashBalanceCents,
    interestRateAnnual,
    accountId
  );

  revalidatePath('/comptes');
  revalidatePath(`/comptes/${accountId}`);
  revalidatePath('/transactions');
  revalidatePath('/flux');
  revalidatePath('/');
  revalidatePath('/projections');
}
