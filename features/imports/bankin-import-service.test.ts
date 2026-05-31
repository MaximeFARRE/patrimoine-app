import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { importBankinCsvWithDb, previewBankinCsv } from './bankin-import-service';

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
});

function createTestDb(): Database.Database {
  const db = new Database(':memory:');
  const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
  db.exec(schema);
  return db;
}
