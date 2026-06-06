import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import { getProjectionsPageData } from './queries';

describe('projections queries', () => {
  beforeEach(() => {
    const db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;

    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice'), (2, 'Bob')").run();
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, opening_balance_cents)
      VALUES
        (1, 1, 'Compte Alice', 'checking', 'EUR', 100000),
        (2, 1, 'Credit Alice', 'loan', 'EUR', -500000),
        (3, 2, 'Compte Bob', 'checking', 'EUR', 300000),
        (4, 2, 'Credit Bob', 'loan', 'EUR', -700000)
    `
    ).run();
    db.prepare(
      `
      INSERT INTO transactions (account_id, person_id, booked_at, label, category, direction, amount_cents)
      VALUES
        (1, 1, '2026-06-01', 'Salaire Alice', 'Revenus', 'inflow', 400000),
        (1, 1, '2026-06-02', 'Loyer Alice', 'Logement', 'outflow', 120000),
        (3, 2, '2026-06-01', 'Salaire Bob', 'Revenus', 'inflow', 300000)
    `
    ).run();
    db.prepare(
      `
      INSERT INTO credits (
        account_id, person_id, capital_cents, rate_annual, duration_months, date_start, insurance_monthly_cents
      )
      VALUES
        (2, 1, 500000, 2.0, 120, '2026-01-01', 1000),
        (4, 2, 700000, 3.0, 180, '2026-01-01', 1500)
    `
    ).run();
  });

  it('initializes defaults for a scope and filters credits by person', () => {
    const alice = getProjectionsPageData({ type: 'person', personId: 1 }, 'Alice');

    expect(Object.keys(alice.presets).sort()).toEqual(['optimiste', 'pessimiste', 'realiste']);
    expect(alice.credits.map((credit) => credit.account_name)).toEqual(['Credit Alice']);
    expect(alice.base.currentCash).toBe(3800);
    expect(alice.base.currentCredits).toBe(5000);
    expect(alice.base.currentSavingsPerYear).toBe(2800 * 12);
  });

  it('aggregates family account balances and credits', () => {
    const family = getProjectionsPageData({ type: 'family' }, 'Famille complete');

    expect(family.credits.map((credit) => credit.account_name).sort()).toEqual([
      'Credit Alice',
      'Credit Bob',
    ]);
    expect(family.base.currentCash).toBe(9800);
    expect(family.base.currentCredits).toBe(12000);
  });
});
