import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import { getAccountsPageData } from '../accounts/queries';
import { getCashflowData } from '../cashflow/queries';
import { getScopeSelectorData } from './queries';

describe('person and family scopes', () => {
  beforeEach(() => {
    const db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;

    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice')").run();
    db.prepare("INSERT INTO persons (id, display_name) VALUES (2, 'Bob')").run();
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, opening_balance_cents)
      VALUES
        (1, 1, 'Compte Alice', 'checking', 'EUR', 10000),
        (2, 2, 'Compte Bob', 'savings', 'EUR', 20000)
    `
    ).run();
    db.prepare(
      `
      INSERT INTO transactions (account_id, person_id, booked_at, label, category, direction, amount_cents)
      VALUES
        (1, 1, '2026-05-01', 'Salaire Alice', 'Salaire', 'inflow', 5000),
        (2, 2, '2026-05-02', 'Courses Bob', 'Vie courante', 'outflow', 2000)
    `
    ).run();
  });

  it('builds a family option and one option per person', () => {
    const scopeData = getScopeSelectorData('person:2');

    expect(scopeData.activeScope).toEqual({ type: 'person', personId: 2 });
    expect(scopeData.activeLabel).toBe('Bob');
    expect(scopeData.options).toEqual([
      { label: 'Famille complète', value: 'family' },
      { label: 'Alice', value: 'person:1' },
      { label: 'Bob', value: 'person:2' },
    ]);
  });

  it('aggregates family data and filters person data', () => {
    const familyAccounts = getAccountsPageData({ type: 'family' });
    const aliceAccounts = getAccountsPageData({ type: 'person', personId: 1 });
    const bobAccounts = getAccountsPageData({ type: 'person', personId: 2 });
    const bobCashflow = getCashflowData(12, { type: 'person', personId: 2 });

    expect(familyAccounts.totals.totalBalanceCents).toBe(33000);
    expect(aliceAccounts.totals.totalBalanceCents).toBe(15000);
    expect(bobAccounts.accounts.map((account) => account.name)).toEqual(['Compte Bob']);
    expect(bobCashflow.averages12m.expensesCents).toBe(2000);
    expect(bobCashflow.averages12m.incomeCents).toBe(0);
  });
});
