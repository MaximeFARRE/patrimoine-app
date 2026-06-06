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

  const paCheck = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='private_assets'")
    .get();
  if (paCheck) {
    const paTableInfo = db.prepare('PRAGMA table_info(private_assets)').all() as Array<{
      name: string;
    }>;
    const paColumns = new Set(paTableInfo.map((c) => c.name));

    if (!paColumns.has('provider')) {
      db.prepare('ALTER TABLE private_assets ADD COLUMN provider TEXT').run();
    }
    if (!paColumns.has('initial_total_investment_cents')) {
      db.prepare(
        'ALTER TABLE private_assets ADD COLUMN initial_total_investment_cents INTEGER'
      ).run();
    }
  }

  const accountsCheck = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='accounts'")
    .get();
  if (accountsCheck) {
    const tableInfo = db.prepare('PRAGMA table_info(accounts)').all() as Array<{
      name: string;
    }>;
    const columns = new Set(tableInfo.map((c) => c.name));

    if (!columns.has('cash_balance_cents')) {
      db.prepare('ALTER TABLE accounts ADD COLUMN cash_balance_cents INTEGER DEFAULT NULL').run();
    }
    if (!columns.has('interest_rate_annual')) {
      db.prepare('ALTER TABLE accounts ADD COLUMN interest_rate_annual REAL DEFAULT NULL').run();
    }
  }

  const schemaPath = join(process.cwd(), 'lib', 'db', 'schema.sql');
  const schema = readFileSync(schemaPath, 'utf8');
  db.exec(schema);

  seedDefaultMarketData();
}

function seedDefaultMarketData(): void {
  const db = getDb();
  const defaults = [
    ['US02079K3059', 'GOOGL'],
    ['US0231351067', 'AMZN'],
    ['US0846707026', 'BRK-B'],
    ['US09247X1019', 'BLK'],
    ['US09857L1089', 'BKNG'],
    ['US11135F1012', 'AVGO'],
    ['US19260Q1076', 'COIN'],
    ['US2546871060', 'DIS'],
    ['US30303M1027', 'META'],
    ['US5949181045', 'MSFT'],
    ['US67066G1040', 'NVDA'],
    ['US88160R1014', 'TSLA'],
    ['US8923561067', 'TSCO'],
    ['US92826C8394', 'V'],
    ['CNE100000296', '1211.HK'],
    ['FR0000120644', 'BN.PA'],
    ['FR0010221234', 'ETL.PA'],
    ['FR0000121014', 'MC.PA'],
    ['FR0011550193', 'MEUD.PA'],
    ['FR0013412020', 'PAEEM.PA'],
    ['FR001400U5Q4', 'WPEA.PA'],
    ['IE00B5M1WJ87', 'EUDI.DE'],
  ];

  const insert = db.prepare(`
    INSERT OR IGNORE INTO asset_market_data(asset_id, market_symbol, note)
    SELECT id, ?, 'default'
    FROM assets
    WHERE symbol = ?
  `);

  for (const [symbol, marketSymbol] of defaults) {
    insert.run(marketSymbol, symbol);
  }
}
