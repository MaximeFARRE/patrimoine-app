import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createAccountAction, deleteAccountAction, updateAccountAction } from './actions';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

describe('accounts server actions', () => {
  let db: Database.Database;

  beforeEach(() => {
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
    formData.append('cashBalance', '250');
    formData.append('interestRateAnnual', '3.5');

    await createAccountAction(formData);

    const accounts = db
      .prepare(
        'SELECT name, account_type, institution, opening_balance_cents, cash_balance_cents, interest_rate_annual FROM accounts'
      )
      .all();
    expect(accounts).toEqual([
      {
        name: 'Test Account',
        account_type: 'savings',
        institution: 'Test Bank',
        opening_balance_cents: 150050,
        cash_balance_cents: 25000,
        interest_rate_annual: 3.5,
      },
    ]);
  });

  it('updates an account', async () => {
    // Insert person and account
    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Famille')").run();
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, institution, opening_balance_cents, cash_balance_cents, interest_rate_annual)
      VALUES (99, 1, 'Old Name', 'checking', 'EUR', 'Old Bank', 50000, NULL, NULL)
    `
    ).run();

    const formData = new FormData();
    formData.append('name', 'New Name');
    formData.append('accountType', 'savings');
    formData.append('institution', 'New Bank');
    formData.append('openingBalance', '600.75');
    formData.append('currency', 'USD');
    formData.append('cashBalance', '100');
    formData.append('interestRateAnnual', '2.25');

    await updateAccountAction(99, formData);

    const account = db
      .prepare(
        'SELECT name, account_type, institution, opening_balance_cents, currency, cash_balance_cents, interest_rate_annual FROM accounts WHERE id = 99'
      )
      .get() as {
      name: string;
      account_type: string;
      institution: string;
      opening_balance_cents: number;
      currency: string;
      cash_balance_cents: number;
      interest_rate_annual: number;
    };

    expect(account).toEqual({
      name: 'New Name',
      account_type: 'savings',
      institution: 'New Bank',
      opening_balance_cents: 60075,
      currency: 'USD',
      cash_balance_cents: 10000,
      interest_rate_annual: 2.25,
    });
  });

  it('deletes an account', async () => {
    // Insert person and account
    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Famille')").run();
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, institution, opening_balance_cents)
      VALUES (99, 1, 'Delete Me', 'checking', 'EUR', 'Bank', 10000)
    `
    ).run();

    await deleteAccountAction(99);

    const accounts = db.prepare('SELECT id FROM accounts').all();
    expect(accounts).toHaveLength(0);
  });
});
