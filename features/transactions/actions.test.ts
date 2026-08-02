import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createTransactionAction,
  deleteTransactionAction,
  updateTransactionAction,
} from './actions';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

describe('transactions server actions', () => {
  let db: Database.Database;
  let accountId: number;

  beforeEach(() => {
    db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;

    // Create a person and an account to attach transactions to
    const person = db.prepare("INSERT INTO persons (display_name) VALUES ('Test Famille')").run();
    const result = db
      .prepare(
        `
      INSERT INTO accounts (person_id, name, account_type, currency, institution, opening_balance_cents)
      VALUES (?, 'Test Checking', 'checking', 'EUR', 'Bank', 10000)
    `
      )
      .run(Number(person.lastInsertRowid));
    accountId = Number(result.lastInsertRowid);
  });

  it('creates a manual transaction', async () => {
    const formData = new FormData();
    formData.append('accountId', String(accountId));
    formData.append('bookedAt', '2026-05-30');
    formData.append('label', 'Manual Expense');
    formData.append('category', 'Food');
    formData.append('direction', 'outflow');
    formData.append('amount', '24.99');

    await createTransactionAction(formData);

    const transactions = db
      .prepare('SELECT label, category, direction, amount_cents, source FROM transactions')
      .all();
    expect(transactions).toEqual([
      {
        label: 'Manual Expense',
        category: 'Food',
        direction: 'outflow',
        amount_cents: 2499,
        source: 'manual',
      },
    ]);
  });

  it('updates a transaction', async () => {
    // Insert transaction
    const txResult = db
      .prepare(
        `
      INSERT INTO transactions (account_id, person_id, booked_at, label, category, direction, amount_cents, source)
      VALUES (?, 1, '2026-05-30', 'Old Label', 'Old Cat', 'outflow', 1500, 'manual')
    `
      )
      .run(accountId);
    const txId = Number(txResult.lastInsertRowid);

    const formData = new FormData();
    formData.append('accountId', String(accountId));
    formData.append('bookedAt', '2026-05-31');
    formData.append('label', 'New Label');
    formData.append('category', 'New Cat');
    formData.append('direction', 'inflow');
    formData.append('amount', '35.50');

    await updateTransactionAction(txId, formData);

    const transaction = db
      .prepare(
        'SELECT booked_at, label, category, direction, amount_cents, account_id FROM transactions WHERE id = ?'
      )
      .get(txId) as {
      booked_at: string;
      label: string;
      category: string;
      direction: string;
      amount_cents: number;
      account_id: number;
    };

    expect(transaction).toEqual({
      booked_at: '2026-05-31',
      label: 'New Label',
      category: 'New Cat',
      direction: 'inflow',
      amount_cents: 3550,
      account_id: accountId,
    });
  });

  it('deletes a transaction', async () => {
    // Insert transaction
    const txResult = db
      .prepare(
        `
      INSERT INTO transactions (account_id, person_id, booked_at, label, category, direction, amount_cents, source)
      VALUES (?, 1, '2026-05-30', 'Delete Me', 'Food', 'outflow', 1500, 'manual')
    `
      )
      .run(accountId);
    const txId = Number(txResult.lastInsertRowid);

    await deleteTransactionAction(txId);

    const transactions = db.prepare('SELECT id FROM transactions').all();
    expect(transactions).toHaveLength(0);
  });

  it('lets a manual edit include an imported transfer back in cashflow', async () => {
    const txResult = db
      .prepare(
        `
        INSERT INTO transactions (
          account_id, person_id, booked_at, label, category, direction, amount_cents, source,
          is_internal_transfer, is_excluded_from_cashflow, transfer_group_id
        )
        VALUES (?, 1, '2026-05-30', 'Virement', 'Flux financiers', 'outflow', 50000,
          'bankin', 1, 1, 'transfer-1')
        `
      )
      .run(accountId);
    const txId = Number(txResult.lastInsertRowid);
    const formData = new FormData();
    formData.append('accountId', String(accountId));
    formData.append('bookedAt', '2026-05-30');
    formData.append('label', 'Dépense reclassée');
    formData.append('category', 'Achats personnels');
    formData.append('direction', 'outflow');
    formData.append('amount', '500');

    await updateTransactionAction(txId, formData);

    expect(
      db
        .prepare(
          `
          SELECT category, is_internal_transfer, is_excluded_from_cashflow, transfer_group_id
          FROM transactions WHERE id = ?
          `
        )
        .get(txId)
    ).toEqual({
      category: 'Achats personnels',
      is_internal_transfer: 0,
      is_excluded_from_cashflow: 0,
      transfer_group_id: null,
    });
  });

  it('creates manually excluded transactions when requested', async () => {
    const formData = new FormData();
    formData.append('accountId', String(accountId));
    formData.append('bookedAt', '2026-05-30');
    formData.append('label', 'Épargne manuelle');
    formData.append('category', 'Epargne');
    formData.append('direction', 'outflow');
    formData.append('amount', '250');
    formData.append('excludeFromCashflow', 'on');

    await createTransactionAction(formData);

    expect(db.prepare('SELECT is_excluded_from_cashflow FROM transactions').get()).toEqual({
      is_excluded_from_cashflow: 1,
    });
  });
});
