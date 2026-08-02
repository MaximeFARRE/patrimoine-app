import type Database from 'better-sqlite3';

import { calculateCounterpartyShareCents } from './label';

export type InterPersonBalance = {
  personId: number;
  displayName: string;
  netReceivableCents: number;
};

export function addInterPersonEntryWithDb(
  db: Database.Database,
  input: {
    entryDate: string;
    creditorPersonId: number;
    debtorPersonId: number;
    amountCents: number;
    entryType: 'settlement' | 'adjustment';
    transactionId?: number | null;
    transferGroupId?: string | null;
    note?: string | null;
  }
): number {
  if (input.creditorPersonId === input.debtorPersonId) {
    throw new Error('Les deux personnes doivent être différentes.');
  }
  if (input.amountCents <= 0) throw new Error('Le montant doit être supérieur à zéro.');

  const result = db
    .prepare(
      `
      INSERT INTO inter_person_entries(
        entry_date, creditor_person_id, debtor_person_id, amount_cents, entry_type,
        transaction_id, transfer_group_id, note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `
    )
    .run(
      input.entryDate,
      input.creditorPersonId,
      input.debtorPersonId,
      input.amountCents,
      input.entryType,
      input.transactionId ?? null,
      input.transferGroupId ?? null,
      input.note?.trim() || null
    );
  return Number(result.lastInsertRowid);
}

export function getInterPersonBalancesWithDb(db: Database.Database): InterPersonBalance[] {
  const people = db
    .prepare('SELECT id, display_name FROM persons ORDER BY display_name, id')
    .all() as Array<{ id: number; display_name: string }>;
  const balances = new Map(people.map((person) => [person.id, 0]));

  const shared = db
    .prepare(
      `
      SELECT shared_transactions.payer_person_id, shared_transactions.counterparty_person_id,
        shared_transactions.counterparty_pct, transactions.amount_cents
      FROM shared_transactions
      JOIN transactions ON transactions.id = shared_transactions.transaction_id
      `
    )
    .all() as Array<{
    payer_person_id: number;
    counterparty_person_id: number;
    counterparty_pct: number;
    amount_cents: number;
  }>;
  for (const item of shared) {
    const share = calculateCounterpartyShareCents(item.amount_cents, item.counterparty_pct);
    balances.set(item.payer_person_id, (balances.get(item.payer_person_id) ?? 0) + share);
    balances.set(
      item.counterparty_person_id,
      (balances.get(item.counterparty_person_id) ?? 0) - share
    );
  }

  const entries = db
    .prepare(
      `
      SELECT inter_person_entries.*, transactions.amount_cents AS transaction_amount_cents
      FROM inter_person_entries
      LEFT JOIN transactions ON transactions.id = inter_person_entries.transaction_id
      `
    )
    .all() as Array<{
    creditor_person_id: number;
    debtor_person_id: number;
    amount_cents: number;
    entry_type: 'settlement' | 'adjustment';
    transaction_amount_cents: number | null;
  }>;
  for (const entry of entries) {
    const amount = entry.transaction_amount_cents ?? entry.amount_cents;
    const sign = entry.entry_type === 'adjustment' ? 1 : -1;
    balances.set(
      entry.creditor_person_id,
      (balances.get(entry.creditor_person_id) ?? 0) + sign * amount
    );
    balances.set(
      entry.debtor_person_id,
      (balances.get(entry.debtor_person_id) ?? 0) - sign * amount
    );
  }

  return people.map((person) => ({
    personId: person.id,
    displayName: person.display_name,
    netReceivableCents: balances.get(person.id) ?? 0,
  }));
}
