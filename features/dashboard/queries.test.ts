import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { closeDb } from '../../lib/db/client';
import { getDashboardData } from './queries';

describe('dashboard queries', () => {
  beforeEach(() => {
    closeDb();
    const db = new Database(':memory:');
    db.exec(readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8'));
    globalThis.patrimoineDb = db;
    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice'), (2, 'Bob')").run();
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, opening_balance_cents)
      VALUES
        (1, 1, 'Compte Alice', 'checking', 'EUR', 100000),
        (2, 2, 'Compte Bob', 'checking', 'EUR', 200000)
      `
    ).run();
    db.prepare(
      `
      INSERT INTO transactions (
        account_id, person_id, booked_at, label, category, direction, amount_cents,
        is_excluded_from_cashflow
      )
      VALUES
        (1, 1, '2026-06-01', 'Salaire Alice', 'Salaire', 'inflow', 300000, 0),
        (1, 1, '2026-06-02', 'Dépenses Alice', 'Vie courante', 'outflow', 200000, 0),
        (1, 1, '2026-06-03', 'Placement Alice', 'Flux financiers', 'outflow', 50000, 1),
        (2, 2, '2026-06-01', 'Salaire Bob', 'Salaire', 'inflow', 500000, 0),
        (2, 2, '2026-06-02', 'Dépenses Bob', 'Vie courante', 'outflow', 350000, 0)
      `
    ).run();
  });

  afterEach(() => closeDb());

  it('isolates investment capacity for a person scope', () => {
    const alice = getDashboardData({ type: 'person', personId: 1 }, 'Alice');

    expect(alice.investmentCapacity.trailingTwelveMonths).toMatchObject({
      incomeCents: 300000,
      expensesCents: 200000,
      savingsCents: 100000,
    });
    expect(alice.investmentCapacity.monthsOfExpensesCovered).toBe(0.75);
  });

  it('aggregates investment capacity for the family scope', () => {
    const family = getDashboardData({ type: 'family' }, 'Famille');

    expect(family.investmentCapacity.trailingTwelveMonths).toMatchObject({
      incomeCents: 800000,
      expensesCents: 550000,
      savingsCents: 250000,
    });
    expect(family.investmentCapacity.positiveSavingsMonths).toBe(1);
    expect(family.investmentCapacity.observedMonths).toBe(1);
    expect(family.investmentCapacity.trend).toBeNull();
  });

  it('splits shared expenses and exposes a zero-sum personal counter', () => {
    const db = globalThis.patrimoineDb!;
    const expense = db
      .prepare("SELECT id FROM transactions WHERE label = 'Dépenses Alice'")
      .get() as { id: number };
    db.prepare(
      `INSERT INTO shared_transactions(
        transaction_id, payer_person_id, counterparty_person_id, counterparty_pct, allocation_source
      ) VALUES (?, 1, 2, 50, 'manual')`
    ).run(expense.id);

    const alice = getDashboardData({ type: 'person', personId: 1 }, 'Alice');
    const bob = getDashboardData({ type: 'person', personId: 2 }, 'Bob');
    const family = getDashboardData({ type: 'family' }, 'Famille');

    expect(alice.summary.monthOutflowCents).toBe(100000);
    expect(bob.summary.monthOutflowCents).toBe(450000);
    expect(family.summary.monthOutflowCents).toBe(550000);
    expect(alice.interPersonBalanceCents).toBe(100000);
    expect(bob.interPersonBalanceCents).toBe(-100000);
  });

  it('values foreign balances at the latest rate and cashflow at the booking-date rate', () => {
    const db = globalThis.patrimoineDb!;
    db.prepare(
      `INSERT INTO accounts(id, person_id, name, account_type, currency, opening_balance_cents)
       VALUES (3, 1, 'Revolut USD', 'savings', 'USD', 10000)`
    ).run();
    db.prepare(
      `INSERT INTO transactions(account_id, person_id, booked_at, label, category, direction, amount_cents)
       VALUES (3, 1, '2026-06-10', 'Interest paid', 'Interest income', 'inflow', 10000)`
    ).run();
    db.prepare(
      `INSERT INTO fx_rates(base_ccy, quote_ccy, asof, rate)
       VALUES ('USD', 'EUR', '2026-06-01', 0.9), ('USD', 'EUR', '2026-08-01', 0.8)`
    ).run();

    const family = getDashboardData({ type: 'family' }, 'Famille');

    expect(family.summary.liquidAssetsCents).toBe(516000);
    expect(family.summary.monthInflowCents).toBe(809000);
  });

  it('keeps distinct ids for operations sharing the same date and label', () => {
    const db = globalThis.patrimoineDb!;
    db.prepare(
      `INSERT INTO transactions(
        account_id, person_id, booked_at, label, category, direction, amount_cents
      ) VALUES
        (1, 1, '2026-06-04', 'Ajustement solde espèces Trade Republic',
          'Ajustement', 'inflow', 100),
        (1, 1, '2026-06-04', 'Ajustement solde espèces Trade Republic',
          'Ajustement', 'outflow', 200)`
    ).run();

    const data = getDashboardData({ type: 'family' }, 'Famille');
    const adjustments = data.recentTransactions.filter(
      (transaction) => transaction.label === 'Ajustement solde espèces Trade Republic'
    );

    expect(adjustments).toHaveLength(2);
    expect(new Set(adjustments.map((transaction) => transaction.id)).size).toBe(2);
  });
});
