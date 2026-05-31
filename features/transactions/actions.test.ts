import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { createTransactionAction, deleteTransactionAction } from './actions';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

describe('transactions server actions', () => {
  let db: Database.Database;
  let accountId: number;

  beforeAll(() => {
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

  it('deletes a transaction', async () => {
    const tx = db.prepare('SELECT id FROM transactions LIMIT 1').get() as { id: number };
    await deleteTransactionAction(tx.id);

    const transactions = db.prepare('SELECT id FROM transactions').all();
    expect(transactions).toHaveLength(0);
  });
});
