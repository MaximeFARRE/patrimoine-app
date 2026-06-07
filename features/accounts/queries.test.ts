import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

import { getAccountDetailPageData } from './queries';

describe('accounts queries', () => {
  let db: Database.Database;

  beforeAll(() => {
    db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;

    // Seed some base data
    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Famille')").run();
  });

  it('returns null for non-existent accounts', () => {
    const data = getAccountDetailPageData(9999);
    expect(data).toBeNull();
  });

  it('retrieves detailed account data correctly', () => {
    // Insert account
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, institution, opening_balance_cents)
      VALUES (42, 1, 'Compte Courant Test', 'checking', 'EUR', 'Boursorama', 100000)
    `
    ).run();

    // Insert transactions
    db.prepare(
      `
      INSERT INTO transactions (account_id, person_id, booked_at, label, category, direction, amount_cents)
      VALUES 
        (42, 1, '2026-05-10', 'Salaire', 'Salaire', 'inflow', 200000),
        (42, 1, '2026-05-12', 'Courses', 'Alimentation', 'outflow', 50000),
        (42, 1, '2026-05-15', 'Non classé', 'Non classe', 'outflow', 10000)
    `
    ).run();

    const data = getAccountDetailPageData(42);
    expect(data).not.toBeNull();
    if (!data) return;

    // Validate account info
    expect(data.account).toEqual({
      id: 42,
      name: 'Compte Courant Test',
      type: 'checking',
      currency: 'EUR',
      institution: 'Boursorama',
      openingBalanceCents: 100000,
      balanceCents: 240000, // 100000 + 200000 - 50000 - 10000
      transactionCount: 3,
      latestTransactionDate: '2026-05-15',
      cashBalanceCents: null,
      interestRateAnnual: null,
    });

    // Validate transactions list (sorted DESC by bookedAt)
    expect(data.transactions).toHaveLength(3);
    expect(data.transactions[0].label).toBe('Non classé');
    expect(data.transactions[0].category).toBe('Non classe');
    expect(data.transactions[2].label).toBe('Salaire');

    // Validate monthly balances (should end at anchor month '2026-05' and go back 12 months)
    expect(data.monthlyBalances).toHaveLength(12);
    const lastMonthBalance = data.monthlyBalances.at(-1);
    expect(lastMonthBalance?.month).toBe('2026-05');
    expect(lastMonthBalance?.balanceCents).toBe(240000);

    // Validate quality issues
    // Should have 'uncategorized-transactions' issue since one category is 'Non classe'
    const uncategorizedIssue = data.qualityIssues.find(
      (issue) => issue.id === 'uncategorized-transactions'
    );
    expect(uncategorizedIssue).toBeDefined();
    expect(uncategorizedIssue?.severity).toBe('high');
  });
});
