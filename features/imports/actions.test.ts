import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { revalidatePath } from 'next/cache';
import { syncHistoricalMarketData } from '../../lib/legacy/sync-market-data';

import {
  rollbackImportBatchAction,
  saveBankinCategoryMappingAction,
  syncHistoricalMarketDataAction,
} from './actions';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

vi.mock('../../lib/legacy/sync-market-data', () => ({
  syncHistoricalMarketData: vi.fn(),
  syncMarketData: vi.fn(),
}));

describe('imports server actions', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;
    vi.clearAllMocks();
  });

  it('saves and updates a Bankin category mapping', async () => {
    await saveMapping('Supermarche', 'Alimentation', 'Courses');
    await saveMapping('Supermarche', 'Alimentation', 'Alimentation familiale');

    const rows = db
      .prepare(
        `
        SELECT source, source_category, source_parent_category, target_category
        FROM category_mappings
        `
      )
      .all();

    expect(rows).toEqual([
      {
        source: 'bankin',
        source_category: 'Supermarche',
        source_parent_category: 'Alimentation',
        target_category: 'Alimentation familiale',
      },
    ]);
  });

  it('rejects an empty target category', async () => {
    await expect(saveMapping('Supermarche', 'Alimentation', '')).rejects.toThrow(
      'Categorie cible obligatoire.'
    );
  });

  it('rolls back an import batch and revalidates dependent routes', async () => {
    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice')").run();
    db.prepare(
      "INSERT INTO accounts (id, person_id, name, account_type, currency) VALUES (1, 1, 'Compte courant', 'checking', 'EUR')"
    ).run();
    const batch = db
      .prepare(
        "INSERT INTO import_batches (source, original_filename, row_count) VALUES ('bankin', 'bankin.csv', 1)"
      )
      .run();
    const batchId = Number(batch.lastInsertRowid);
    const tx = db
      .prepare(
        `
        INSERT INTO transactions (
          account_id, person_id, booked_at, label, category, direction, amount_cents, source, import_batch_id
        )
        VALUES (1, 1, '2026-07-01', 'Salaire', 'Revenus', 'inflow', 100000, 'bankin', ?)
        `
      )
      .run(batchId);

    db.prepare(
      `
      INSERT INTO import_rows (import_batch_id, row_index, normalized_hash, raw_json, transaction_id)
      VALUES (?, 0, 'hash-1', '{}', ?)
      `
    ).run(batchId, Number(tx.lastInsertRowid));

    await rollbackImportBatchAction(rollbackForm(batchId));

    expect(
      db.prepare('SELECT id FROM transactions WHERE import_batch_id = ?').all(batchId)
    ).toEqual([]);
    expect(db.prepare('SELECT status FROM import_batches WHERE id = ?').get(batchId)).toEqual({
      status: 'rolled_back',
    });
    expect(
      db.prepare('SELECT transaction_id FROM import_rows WHERE import_batch_id = ?').get(batchId)
    ).toEqual({ transaction_id: null });
    expect(vi.mocked(revalidatePath)).toHaveBeenCalledWith('/transactions');
    expect(vi.mocked(revalidatePath)).toHaveBeenCalledWith('/recherche');
  });

  it('rejects invalid rollback batch identifiers', async () => {
    await expect(rollbackImportBatchAction(rollbackForm(0))).rejects.toThrow('Import invalide.');
    expect(vi.mocked(revalidatePath)).not.toHaveBeenCalled();
  });

  it('backfills historical market data and revalidates portfolio views', async () => {
    vi.mocked(syncHistoricalMarketData).mockResolvedValue({ success: true, output: 'done' });

    await syncHistoricalMarketDataAction();

    expect(syncHistoricalMarketData).toHaveBeenCalledOnce();
    expect(revalidatePath).toHaveBeenCalledWith('/parametres');
    expect(revalidatePath).toHaveBeenCalledWith('/portefeuille');
  });

  it('reports historical market sync failures', async () => {
    vi.mocked(syncHistoricalMarketData).mockResolvedValue({
      success: false,
      output: '',
      error: 'Yahoo indisponible',
    });

    await expect(syncHistoricalMarketDataAction()).rejects.toThrow('Yahoo indisponible');
  });
});

async function saveMapping(
  sourceCategory: string,
  sourceParentCategory: string,
  targetCategory: string
) {
  const formData = new FormData();
  formData.append('sourceCategory', sourceCategory);
  formData.append('sourceParentCategory', sourceParentCategory);
  formData.append('targetCategory', targetCategory);

  await saveBankinCategoryMappingAction(formData);
}

function rollbackForm(batchId: number) {
  const formData = new FormData();
  formData.append('batchId', String(batchId));
  return formData;
}
