import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));
import {
  createPrivateAssetAction,
  updatePrivateAssetAction,
  deletePrivateAssetAction,
  addPrivateAssetValuationAction,
  deletePrivateAssetValuationAction,
} from './actions';

describe('private-assets actions', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;

    // Seed dummy people
    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice'), (2, 'Bob')").run();
  });

  it('performs complete CRUD workflow on private assets', async () => {
    // 1. Create asset
    await createPrivateAssetAction({
      name: 'Maison Biarritz',
      assetType: 'real_estate',
      currency: 'EUR',
      ownerNote: 'Résidence secondaire',
      initialValuationCents: 45000000, // 450k € actual
      initialTotalInvestmentCents: 50000000, // 500k € paid
      initialValuationDate: '2026-06-01',
      owners: [
        { personId: 1, ownershipPct: 60 },
        { personId: 2, ownershipPct: 40 },
      ],
    });

    // Verify asset was created
    const asset = db
      .prepare("SELECT * FROM private_assets WHERE name = 'Maison Biarritz'")
      .get() as { id: number; asset_type: string; initial_total_investment_cents: number };
    expect(asset).toBeDefined();
    expect(asset.asset_type).toBe('real_estate');
    expect(asset.initial_total_investment_cents).toBe(50000000);

    // Verify ownerships
    const owners = db
      .prepare('SELECT * FROM private_asset_owners WHERE asset_id = ?')
      .all(asset.id) as Array<{ person_id: number; ownership_pct: number }>;
    expect(owners).toHaveLength(2);
    expect(owners.find((o) => o.person_id === 1)?.ownership_pct).toBe(60);

    // Verify initial valuation
    const valuations = db
      .prepare('SELECT * FROM private_asset_valuations WHERE asset_id = ?')
      .all(asset.id) as Array<{ value_cents: number; id: number }>;
    expect(valuations).toHaveLength(1);
    expect(valuations[0].value_cents).toBe(45000000);

    // 2. Update asset (change owners and metadata)
    await updatePrivateAssetAction({
      id: asset.id,
      name: 'Maison Biarritz Pro',
      assetType: 'real_estate',
      currency: 'EUR',
      ownerNote: 'Nouveau projet',
      initialValuationCents: 46000000,
      initialTotalInvestmentCents: 51000000,
      owners: [
        { personId: 1, ownershipPct: 100 },
        { personId: 2, ownershipPct: 0 },
      ],
    });

    const updatedAsset = db.prepare('SELECT * FROM private_assets WHERE id = ?').get(asset.id) as {
      name: string;
      initial_total_investment_cents: number;
    };
    expect(updatedAsset.name).toBe('Maison Biarritz Pro');
    expect(updatedAsset.initial_total_investment_cents).toBe(51000000);

    const updatedOwners = db
      .prepare('SELECT * FROM private_asset_owners WHERE asset_id = ?')
      .all(asset.id) as Array<{ person_id: number; ownership_pct: number }>;
    expect(updatedOwners).toHaveLength(1); // Bob (0%) should be deleted or filtered out
    expect(updatedOwners[0].person_id).toBe(1);
    expect(updatedOwners[0].ownership_pct).toBe(100);

    // Verify initial valuation was updated in the DB
    const currentValuations = db
      .prepare('SELECT * FROM private_asset_valuations WHERE asset_id = ?')
      .all(asset.id) as Array<{ value_cents: number }>;
    expect(currentValuations).toHaveLength(1);
    expect(currentValuations[0].value_cents).toBe(46000000);

    // 3. Add a valuation
    await addPrivateAssetValuationAction({
      assetId: asset.id,
      valuationDate: '2026-07-01',
      valueCents: 51000000,
      note: 'Revalorisation annuelle',
    });

    const updatedValuations = db
      .prepare(
        'SELECT * FROM private_asset_valuations WHERE asset_id = ? ORDER BY valuation_date DESC'
      )
      .all(asset.id) as Array<{ value_cents: number; id: number }>;
    expect(updatedValuations).toHaveLength(2);
    expect(updatedValuations[0].value_cents).toBe(51000000);

    // 4. Delete valuation
    const valId = updatedValuations[0].id;
    await deletePrivateAssetValuationAction(valId);
    expect(
      db.prepare('SELECT * FROM private_asset_valuations WHERE id = ?').get(valId)
    ).toBeUndefined();

    // 5. Delete asset
    await deletePrivateAssetAction(asset.id);
    expect(db.prepare('SELECT * FROM private_assets WHERE id = ?').get(asset.id)).toBeUndefined();
    expect(
      db.prepare('SELECT * FROM private_asset_owners WHERE asset_id = ?').all(asset.id)
    ).toHaveLength(0);
    expect(
      db.prepare('SELECT * FROM private_asset_valuations WHERE asset_id = ?').all(asset.id)
    ).toHaveLength(0);
  });

  it('rejects ownership totals above 100 percent before writing data', async () => {
    await expect(
      createPrivateAssetAction({
        name: 'SCI familiale',
        assetType: 'real_estate',
        currency: 'EUR',
        initialValuationCents: 30000000,
        initialValuationDate: '2026-07-01',
        owners: [
          { personId: 1, ownershipPct: 70 },
          { personId: 2, ownershipPct: 40 },
        ],
      })
    ).rejects.toThrow('Total ownership percentage cannot exceed 100%. Found: 110%');

    expect(db.prepare('SELECT COUNT(*) AS count FROM private_assets').get()).toEqual({ count: 0 });
    expect(db.prepare('SELECT COUNT(*) AS count FROM private_asset_owners').get()).toEqual({
      count: 0,
    });
    expect(db.prepare('SELECT COUNT(*) AS count FROM private_asset_valuations').get()).toEqual({
      count: 0,
    });
  });

  it('rejects invalid initial valuation dates', async () => {
    await expect(
      createPrivateAssetAction({
        name: 'Fonds non coté',
        assetType: 'private_equity',
        currency: 'EUR',
        initialValuationCents: 2500000,
        initialValuationDate: '07/01/2026',
        owners: [{ personId: 1, ownershipPct: 100 }],
      })
    ).rejects.toThrow('Date invalide (format AAAA-MM-JJ). (Champ: initialValuationDate)');

    expect(db.prepare('SELECT COUNT(*) AS count FROM private_assets').get()).toEqual({ count: 0 });
  });
});
