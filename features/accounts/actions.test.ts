import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { createAccountAction, deleteAccountAction } from './actions';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

describe('accounts server actions', () => {
  let db: Database.Database;

  beforeAll(() => {
    db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;
  });

  it('creates a new account and profile', async () => {
    const formData = new FormData();
    formData.append('name', 'Test Account');
    formData.append('accountType', 'savings');
    formData.append('institution', 'Test Bank');
    formData.append('openingBalance', '1500.50');
    formData.append('currency', 'EUR');

    await createAccountAction(formData);

    const accounts = db
      .prepare('SELECT name, account_type, institution, opening_balance_cents FROM accounts')
      .all();
    expect(accounts).toEqual([
      {
        name: 'Test Account',
        account_type: 'savings',
        institution: 'Test Bank',
        opening_balance_cents: 150050,
      },
    ]);
  });

  it('deletes an account', async () => {
    const account = db.prepare('SELECT id FROM accounts LIMIT 1').get() as { id: number };
    await deleteAccountAction(account.id);

    const accounts = db.prepare('SELECT id FROM accounts').all();
    expect(accounts).toHaveLength(0);
  });
});
