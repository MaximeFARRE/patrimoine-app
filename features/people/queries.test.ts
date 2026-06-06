import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import { getPeoplePageData } from './queries';

describe('people queries', () => {
  beforeEach(() => {
    const db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;

    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice'), (2, 'Bob')").run();
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency)
      VALUES
        (10, 1, 'Compte Alice', 'checking', 'EUR'),
        (11, 1, 'PEA Alice', 'brokerage', 'EUR')
      `
    ).run();
    db.prepare(
      `
      INSERT INTO transactions (account_id, person_id, booked_at, label, category, direction, amount_cents)
      VALUES
        (10, 1, '2026-05-01', 'Salaire', 'Revenus', 'inflow', 300000),
        (11, 1, '2026-06-01', 'Achat ETF', 'Epargne', 'outflow', 50000)
      `
    ).run();
  });

  it('returns people with usage counters ordered by name', () => {
    const data = getPeoplePageData();

    expect(data.people).toEqual([
      {
        id: 1,
        displayName: 'Alice',
        accountCount: 2,
        transactionCount: 2,
        latestTransactionDate: '2026-06-01',
      },
      {
        id: 2,
        displayName: 'Bob',
        accountCount: 0,
        transactionCount: 0,
        latestTransactionDate: null,
      },
    ]);
  });
});
