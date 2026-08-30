import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import { getPortfolioPageData } from './queries';

describe('portfolio queries', () => {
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
        (1, 1, 'PEA Alice', 'brokerage', 'EUR', 0),
        (2, 2, 'CTO Bob', 'brokerage', 'EUR', 0)
    `
    ).run();
    db.prepare(
      `
      INSERT INTO assets (id, symbol, name, asset_type, currency)
      VALUES
        (1, 'CW8', 'Amundi MSCI World', 'etf', 'EUR'),
        (2, 'AAPL', 'Apple Inc.', 'action', 'USD')
    `
    ).run();
    db.prepare(
      `
      INSERT INTO prices (asset_id, date, price_cents, currency, source)
      VALUES
        (1, '2026-06-01', 10000, 'EUR', 'test'),
        (2, '2026-06-01', 20000, 'USD', 'test')
    `
    ).run();
    db.prepare(
      "INSERT INTO fx_rates (base_ccy, quote_ccy, asof, rate) VALUES ('USD', 'EUR', '2026-06-01', 0.9)"
    ).run();
    db.prepare(
      `
      INSERT INTO transactions (
        account_id, person_id, booked_at, label, category, direction, amount_cents,
        transaction_type, asset_id, quantity, unit_price_cents, fees_cents
      )
      VALUES
        (1, 1, '2026-06-01', 'Achat CW8', 'Epargne', 'outflow', 20000, 'ACHAT', 1, 2, 10000, 0),
        (1, 1, '2026-06-02', 'Dividende CW8', 'Dividendes', 'inflow', 300, 'DIVIDENDE', 1, NULL, NULL, 0),
        (1, 1, '2026-06-03', 'Intérêts Trade Republic', 'Intérêts', 'inflow', 125, NULL, NULL, NULL, NULL, 0),
        (2, 2, '2026-06-01', 'Achat AAPL', 'Epargne', 'outflow', 18000, 'ACHAT', 2, 1, 20000, 0),
        (2, 2, '2026-06-03', 'Intérêts CTO Bob', 'Intérêts', 'inflow', 75, NULL, NULL, NULL, NULL, 0)
    `
    ).run();
  });

  it('aggregates family positions and filters person transactions', () => {
    const family = getPortfolioPageData({ type: 'family' });
    const alice = getPortfolioPageData({ type: 'person', personId: 1 });

    expect(family.transactions.map((tx) => tx.assetSymbol)).toEqual(['CW8', 'AAPL', 'CW8']);
    expect(family.summary.positions).toHaveLength(2);
    expect(family.summary.totalValuationCents).toBe(38000);
    expect(family.incomeSummary).toEqual({
      dividendsCents: 300,
      interestCents: 200,
      totalCents: 500,
    });
    expect(family.analytics.hasHistory).toBe(true);
    expect(family.analytics.monthlyValuations).toBeDefined();
    expect(family.assetPerformanceComparison.map((series) => series.label)).toEqual([
      'AAPL',
      'CW8',
    ]);

    expect(alice.accounts.map((account) => account.name)).toEqual(['PEA Alice']);
    expect(alice.transactions.map((tx) => tx.assetSymbol)).toEqual(['CW8', 'CW8']);
    expect(alice.summary.positions).toHaveLength(1);
    expect(alice.summary.totalValuationCents).toBe(20000);
    expect(alice.incomeSummary).toEqual({
      dividendsCents: 300,
      interestCents: 125,
      totalCents: 425,
    });
    expect(alice.analytics.hasHistory).toBe(true);
    expect(alice.analytics.monthlyValuations).toBeDefined();
    expect(alice.assetPerformanceComparison.map((series) => series.label)).toEqual(['CW8']);
  });

  it('weights a shared portfolio without changing the family total', () => {
    const db = globalThis.patrimoineDb!;
    db.prepare(
      'INSERT INTO account_ownerships(account_id, person_id, ownership_pct) VALUES (1, 1, 50), (1, 2, 50)'
    ).run();

    const family = getPortfolioPageData({ type: 'family' });
    const alice = getPortfolioPageData({ type: 'person', personId: 1 });
    const bob = getPortfolioPageData({ type: 'person', personId: 2 });

    expect(family.summary.positions.find((item) => item.accountId === 1)?.quantity).toBe(2);
    expect(alice.summary.positions.find((item) => item.accountId === 1)?.quantity).toBe(1);
    expect(bob.summary.positions.find((item) => item.accountId === 1)?.quantity).toBe(1);
  });
});
