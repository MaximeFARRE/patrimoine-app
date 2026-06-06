import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { getPrivateAssetsPageData, getPrivateAssetsSumCents } from './queries';

describe('private-assets queries', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;

    // Seed data
    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice'), (2, 'Bob')").run();

    // Asset 1: Real estate owned 50% by Alice, 50% by Bob (100% total)
    db.prepare(
      `
      INSERT INTO private_assets (id, name, asset_type, currency, owner_note, initial_total_investment_cents)
      VALUES (1, 'Maison Biarritz', 'real_estate', 'EUR', 'Résidence de vacances', 50000000)
    `
    ).run();
    db.prepare(
      'INSERT INTO private_asset_owners (asset_id, person_id, ownership_pct) VALUES (1, 1, 50), (1, 2, 50)'
    ).run();
    db.prepare(
      "INSERT INTO private_asset_valuations (asset_id, valuation_date, value_cents) VALUES (1, '2026-06-01', 50000000)"
    ).run(); // 500k €

    // Asset 2: Private equity owned 10% by Alice, 0% by Bob (10% total)
    db.prepare(
      `
      INSERT INTO private_assets (id, name, asset_type, currency)
      VALUES (2, 'StartUp Tech', 'private_equity', 'EUR')
    `
    ).run();
    db.prepare(
      'INSERT INTO private_asset_owners (asset_id, person_id, ownership_pct) VALUES (2, 1, 10)'
    ).run();
    db.prepare(
      "INSERT INTO private_asset_valuations (asset_id, valuation_date, value_cents) VALUES (2, '2026-06-01', 10000000)"
    ).run(); // 100k €
  });

  it('correctly filters and calculates aggregates for the family scope', () => {
    const data = getPrivateAssetsPageData({ type: 'family' });

    expect(data.scopeType).toBe('family');
    expect(data.scopeId).toBeNull();
    expect(data.assets).toHaveLength(2);

    // Maison Biarritz family ownership = 100%
    const biarritz = data.assets.find((a) => a.id === 1);
    expect(biarritz).toBeDefined();
    expect(biarritz?.activeScopeOwnershipPct).toBe(100);
    expect(biarritz?.quotePartCents).toBe(50000000);
    expect(biarritz?.initialTotalInvestmentCents).toBe(50000000);

    // StartUp Tech family ownership = 10%
    const tech = data.assets.find((a) => a.id === 2);
    expect(tech).toBeDefined();
    expect(tech?.activeScopeOwnershipPct).toBe(10);
    expect(tech?.quotePartCents).toBe(1000000); // 10% of 100k € = 10k €
    expect(tech?.initialTotalInvestmentCents).toBeNull();

    // Total quote parts
    expect(data.totalRealEstateQuotePartCents).toBe(50000000);
    expect(data.totalPrivateEquityQuotePartCents).toBe(1000000);
    expect(data.totalPrivateAssetsQuotePartCents).toBe(51000000);
  });

  it('correctly filters and calculates aggregates for a person scope', () => {
    // Alice (personId = 1) owns 50% of asset 1, and 10% of asset 2
    const aliceData = getPrivateAssetsPageData({ type: 'person', personId: 1 });
    expect(aliceData.assets).toHaveLength(2);
    expect(aliceData.totalRealEstateQuotePartCents).toBe(25000000); // 50% of 500k € = 250k €
    expect(aliceData.totalPrivateEquityQuotePartCents).toBe(1000000); // 10% of 100k € = 10k €
    expect(aliceData.totalPrivateAssetsQuotePartCents).toBe(26000000);

    // Bob (personId = 2) owns 50% of asset 1, and 0% of asset 2
    const bobData = getPrivateAssetsPageData({ type: 'person', personId: 2 });
    expect(bobData.assets).toHaveLength(1); // StartUp Tech is filtered out because ownership = 0%
    expect(bobData.totalRealEstateQuotePartCents).toBe(25000000);
    expect(bobData.totalPrivateEquityQuotePartCents).toBe(0);
    expect(bobData.totalPrivateAssetsQuotePartCents).toBe(25000000);
  });

  it('correctly calculates basic sum helper', () => {
    const familySum = getPrivateAssetsSumCents({ type: 'family' });
    expect(familySum.realEstateCents).toBe(50000000);
    expect(familySum.privateEquityCents).toBe(1000000);
    expect(familySum.totalCents).toBe(51000000);

    const aliceSum = getPrivateAssetsSumCents({ type: 'person', personId: 1 });
    expect(aliceSum.realEstateCents).toBe(25000000);
    expect(aliceSum.privateEquityCents).toBe(1000000);
    expect(aliceSum.totalCents).toBe(26000000);
  });
});
