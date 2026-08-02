import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import { getTransactionsPageData } from './queries';

describe('transactions queries', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    db.exec(readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8'));
    globalThis.patrimoineDb = db;
    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Famille')").run();
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency)
      VALUES (1, 1, 'Compte courant', 'checking', 'EUR')
      `
    ).run();
  });

  it('keeps transfers visible without counting them as income or expenses', () => {
    db.prepare(
      `
      INSERT INTO transactions (
        account_id, person_id, booked_at, label, category, direction, amount_cents, source,
        is_internal_transfer, is_excluded_from_cashflow
      )
      VALUES
        (1, 1, '2026-01-01', 'Salaire', 'Salaire', 'inflow', 200000, 'bankin', 0, 0),
        (1, 1, '2026-01-02', 'Courses', 'Courses', 'outflow', 5000, 'bankin', 0, 0),
        (1, 1, '2026-01-03', 'Virement livret', 'Flux financiers', 'outflow', 50000,
          'bankin', 1, 1)
      `
    ).run();

    const data = getTransactionsPageData({});

    expect(data.transactions).toHaveLength(3);
    expect(
      data.transactions.find((transaction) => transaction.label === 'Virement livret')
    ).toMatchObject({ isExcludedFromCashflow: true });
    expect(data.totals).toEqual({
      inflowCents: 200000,
      outflowCents: 5000,
      netCents: 195000,
      count: 3,
    });
  });

  it('keeps the native amount while using the booking-date euro value in totals', () => {
    db.prepare(
      `INSERT INTO accounts(id, person_id, name, account_type, currency)
       VALUES (2, 1, 'Revolut USD', 'savings', 'USD')`
    ).run();
    db.prepare(
      `INSERT INTO fx_rates(base_ccy, quote_ccy, asof, rate)
       VALUES ('USD', 'EUR', '2026-01-01', 0.9)`
    ).run();
    db.prepare(
      `INSERT INTO transactions(account_id, person_id, booked_at, label, category, direction, amount_cents)
       VALUES (2, 1, '2026-01-02', 'Interest paid', 'Interest income', 'inflow', 10000)`
    ).run();

    const data = getTransactionsPageData({});

    expect(data.transactions[0]).toMatchObject({
      amountCents: 10000,
      scopeAmountNativeCents: 10000,
      scopeAmountCents: 9000,
      currency: 'USD',
      isFxMissing: false,
    });
    expect(data.totals.inflowCents).toBe(9000);
  });
});
