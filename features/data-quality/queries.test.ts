import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import { getPortfolioQualityAssets } from './queries';

describe('data quality queries', () => {
  beforeEach(() => {
    const db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;

    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice')").run();
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, institution)
      VALUES (1, 1, 'PEA Alice', 'brokerage', 'EUR', 'Bourse Direct')
      `
    ).run();
    db.prepare(
      `
      INSERT INTO assets (id, symbol, name, asset_type, currency)
      VALUES (1, 'ACME', 'Acme Corp', 'action', 'EUR')
      `
    ).run();
    db.prepare(
      `
      INSERT INTO prices (asset_id, date, price_cents, currency, source)
      VALUES (1, '2026-06-01', 5000, 'EUR', 'test')
      `
    ).run();
    db.prepare(
      `
      INSERT INTO asset_splits (asset_id, date, ratio, source)
      VALUES (1, '2026-05-01', 2, 'test')
      `
    ).run();
    db.prepare(
      `
      INSERT INTO transactions (
        id, account_id, person_id, booked_at, label, category, direction, amount_cents,
        transaction_type, asset_id, quantity, unit_price_cents, fees_cents
      )
      VALUES
        (1, 1, 1, '2026-04-01', 'Achat ACME', 'Investissement', 'outflow', 100000, 'ACHAT', 1, 10, 10000, 0),
        (2, 1, 1, '2026-06-01', 'Vente ACME', 'Investissement', 'inflow', 25000, 'VENTE', 1, 5, 5000, 0)
      `
    ).run();
  });

  it('uses split-adjusted portfolio positions for active asset quantities', () => {
    const assets = getPortfolioQualityAssets({ type: 'family' });

    expect(assets).toEqual([
      {
        assetId: 1,
        symbol: 'ACME',
        name: 'Acme Corp',
        assetType: 'action',
        currency: 'EUR',
        activeQuantity: 15,
        latestPriceDate: '2026-06-01',
      },
    ]);
  });
});
