import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { getDb } from './client';

export function migrateDatabase(): void {
  const db = getDb();

  // Safely alter transactions table to add stock portfolio columns if they do not exist
  const tableCheck = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='transactions'")
    .get();
  if (tableCheck) {
    const tableInfo = db.prepare('PRAGMA table_info(transactions)').all() as Array<{
      name: string;
    }>;
    const columns = new Set(tableInfo.map((c) => c.name));

    if (!columns.has('transaction_type')) {
      db.prepare(
        "ALTER TABLE transactions ADD COLUMN transaction_type TEXT CHECK (transaction_type IN ('ACHAT', 'VENTE', 'DIVIDENDE'))"
      ).run();
    }
    if (!columns.has('asset_id')) {
      db.prepare(
        'ALTER TABLE transactions ADD COLUMN asset_id INTEGER REFERENCES assets(id) ON DELETE SET NULL'
      ).run();
    }
    if (!columns.has('quantity')) {
      db.prepare('ALTER TABLE transactions ADD COLUMN quantity REAL').run();
    }
    if (!columns.has('unit_price_cents')) {
      db.prepare(
        'ALTER TABLE transactions ADD COLUMN unit_price_cents INTEGER CHECK (unit_price_cents >= 0)'
      ).run();
    }
    if (!columns.has('fees_cents')) {
      db.prepare('ALTER TABLE transactions ADD COLUMN fees_cents INTEGER NOT NULL DEFAULT 0').run();
    }
  }

  const schemaPath = join(process.cwd(), 'lib', 'db', 'schema.sql');
  const schema = readFileSync(schemaPath, 'utf8');
  db.exec(schema);
}
