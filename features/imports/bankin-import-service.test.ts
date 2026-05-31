import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  importBankinCsvWithDb,
  previewBankinCsv,
  previewBankinCsvWithDb,
  rollbackImportBatchWithDb,
} from './bankin-import-service';

const csv = `Date,Amount,Description,Account Name,Category Name,Parent Category Name
2026-02-02,5200.00,Salaire,Compte courant,Salaires,Entrées d'argent
2026-02-03,-68.40,Supermarche,Compte courant,Supermarché / Épicerie,Alimentation et restau.
`;

describe('bankin import service', () => {
  it('previews parsed rows', () => {
    const preview = previewBankinCsv(csv);

    expect(preview.parsed).toBe(2);
    expect(preview.skipped).toBe(0);
    expect(preview.accounts).toEqual(['Compte courant']);
    expect(preview.sample).toHaveLength(2);
  });

  it('imports transactions and skips duplicates', () => {
    const db = createTestDb();
    const firstImport = importBankinCsvWithDb(db, csv, 'bankin.csv');
    const secondImport = importBankinCsvWithDb(db, csv, 'bankin.csv');

    expect(firstImport.inserted).toBe(2);
    expect(firstImport.duplicates).toBe(0);
    expect(secondImport.inserted).toBe(0);
    expect(secondImport.duplicates).toBe(2);

    const transactions = db
      .prepare('SELECT label, direction, amount_cents FROM transactions ORDER BY booked_at')
      .all();
    const batches = db.prepare('SELECT source, row_count FROM import_batches ORDER BY id').all();

    expect(transactions).toEqual([
      { label: 'Salaire', direction: 'inflow', amount_cents: 520000 },
      { label: 'Supermarche', direction: 'outflow', amount_cents: 6840 },
    ]);
    expect(batches).toEqual([
      { source: 'bankin', row_count: 2 },
      { source: 'bankin', row_count: 0 },
    ]);
  });

  it('uses stored category mappings during preview and import', () => {
    const db = createTestDb();
    db.prepare(
      `
      INSERT INTO category_mappings(source, source_category, source_parent_category, target_category)
      VALUES ('bankin', 'Supermarché / Épicerie', 'Alimentation et restau.', 'Alimentation familiale')
      `
    ).run();

    const preview = previewBankinCsvWithDb(db, csv);
    const imported = importBankinCsvWithDb(db, csv, 'bankin.csv');
    const rows = db.prepare('SELECT label, category FROM transactions ORDER BY booked_at').all();

    expect(preview.categories).toEqual(['Alimentation familiale', 'Salaire']);
    expect(imported.categories).toEqual(['Alimentation familiale', 'Salaire']);
    expect(rows).toEqual([
      { label: 'Salaire', category: 'Salaire' },
      { label: 'Supermarche', category: 'Alimentation familiale' },
    ]);
  });

  it('rolls back one import batch without touching other transactions', () => {
    const db = createTestDb();
    const imported = importBankinCsvWithDb(db, csv, 'bankin.csv');

    db.prepare(
      `
      INSERT INTO transactions(account_id, person_id, booked_at, label, category, direction, amount_cents, source)
      SELECT id, person_id, '2026-02-04', 'Manuel', 'Loisirs', 'outflow', 1200, 'manual'
      FROM accounts
      LIMIT 1
      `
    ).run();

    const rollback = rollbackImportBatchWithDb(db, imported.batchId);

    expect(rollback).toEqual({ batchId: imported.batchId, deletedTransactions: 2 });
    expect(db.prepare('SELECT COUNT(*) AS count FROM transactions').get()).toEqual({ count: 1 });
    expect(
      db.prepare('SELECT status FROM import_batches WHERE id = ?').get(imported.batchId)
    ).toEqual({
      status: 'rolled_back',
    });
    expect(
      db.prepare('SELECT COUNT(*) AS count FROM import_rows WHERE transaction_id IS NOT NULL').get()
    ).toEqual({ count: 0 });
  });

  it('allows reimporting the same rows after rollback', () => {
    const db = createTestDb();
    const imported = importBankinCsvWithDb(db, csv, 'bankin.csv');

    rollbackImportBatchWithDb(db, imported.batchId);
    const reimported = importBankinCsvWithDb(db, csv, 'bankin.csv');

    expect(reimported.inserted).toBe(2);
    expect(reimported.duplicates).toBe(0);
    expect(db.prepare('SELECT COUNT(*) AS count FROM transactions').get()).toEqual({ count: 2 });
  });

  it('fails clearly when rolling back an unknown batch', () => {
    const db = createTestDb();

    expect(() => rollbackImportBatchWithDb(db, 999)).toThrow('Import introuvable.');
  });
});

function createTestDb(): Database.Database {
  const db = new Database(':memory:');
  const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
  db.exec(schema);
  return db;
}
