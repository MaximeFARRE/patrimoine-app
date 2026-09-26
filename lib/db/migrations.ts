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

  const importRowsCheck = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='import_rows'")
    .get();
  if (importRowsCheck) {
    addColumnIfMissing('import_rows', 'source_row_id', 'TEXT');
    addColumnIfMissing('import_rows', 'source_account_id', 'TEXT');
    addColumnIfMissing('import_rows', 'source_category_id', 'TEXT');
    addColumnIfMissing('import_rows', 'transaction_hash', 'TEXT');
    addColumnIfMissing('import_rows', 'status', "TEXT NOT NULL DEFAULT 'imported'");
  }

  const categoryMappingsCheck = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='category_mappings'")
    .get();
  if (categoryMappingsCheck) {
    addColumnIfMissing('category_mappings', 'source_category_id', 'TEXT');
  }

  const schemaPath = join(process.cwd(), 'lib', 'db', 'schema.sql');
  const schema = readFileSync(schemaPath, 'utf8');
  db.exec(schema);

  db.prepare(
    `
    CREATE TABLE IF NOT EXISTS asset_splits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      ratio REAL NOT NULL CHECK (ratio > 0),
      source TEXT NOT NULL DEFAULT 'manual',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(asset_id, date)
    )
    `
  ).run();
  db.prepare(
    'CREATE INDEX IF NOT EXISTS idx_asset_splits_asset_date ON asset_splits(asset_id, date)'
  ).run();

  const transactionColumns = getColumnSet('transactions');
  if (!transactionColumns.has('is_internal_transfer')) {
    db.prepare(
      'ALTER TABLE transactions ADD COLUMN is_internal_transfer INTEGER NOT NULL DEFAULT 0'
    ).run();
  }
  if (!transactionColumns.has('is_excluded_from_cashflow')) {
    db.prepare(
      'ALTER TABLE transactions ADD COLUMN is_excluded_from_cashflow INTEGER NOT NULL DEFAULT 0'
    ).run();
  }
  if (!transactionColumns.has('transfer_group_id')) {
    db.prepare('ALTER TABLE transactions ADD COLUMN transfer_group_id TEXT').run();
  }

  const importRowColumns = getColumnSet('import_rows');
  if (!importRowColumns.has('source_row_id')) {
    db.prepare('ALTER TABLE import_rows ADD COLUMN source_row_id TEXT').run();
  }
  if (!importRowColumns.has('source_account_id')) {
    db.prepare('ALTER TABLE import_rows ADD COLUMN source_account_id TEXT').run();
  }
  if (!importRowColumns.has('source_category_id')) {
    db.prepare('ALTER TABLE import_rows ADD COLUMN source_category_id TEXT').run();
  }
  if (!importRowColumns.has('transaction_hash')) {
    db.prepare('ALTER TABLE import_rows ADD COLUMN transaction_hash TEXT').run();
  }
  if (!importRowColumns.has('status')) {
    db.prepare("ALTER TABLE import_rows ADD COLUMN status TEXT NOT NULL DEFAULT 'imported'").run();
  }

  const categoryMappingColumns = getColumnSet('category_mappings');
  if (!categoryMappingColumns.has('source_category_id')) {
    db.prepare('ALTER TABLE category_mappings ADD COLUMN source_category_id TEXT').run();
  }

  seedDefaultMarketData();
  normalizeTradeRepublicFinancialData();
  normalizeLinxeaManagementFees();
}

function getColumnSet(table: string): Set<string> {
  const rows = getDb().prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return new Set(rows.map((row) => row.name));
}

function addColumnIfMissing(table: string, column: string, definition: string): void {
  const columns = getColumnSet(table);
  if (!columns.has(column)) {
    getDb().prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run();
  }
}

function normalizeTradeRepublicFinancialData(): void {
  const db = getDb();

  db.prepare(
    `
    UPDATE transactions
    SET category = 'Intérêts'
    WHERE source = 'trade_republic'
      AND asset_id IS NULL
      AND direction = 'inflow'
      AND (
        category = 'Revenus passifs'
        OR lower(label) LIKE '%intérêts trade republic%'
        OR lower(label) LIKE '%zinsen%'
      )
    `
  ).run();

  db.prepare(
    `
    UPDATE transactions
    SET category = 'Dividendes'
    WHERE asset_id IS NOT NULL
      AND transaction_type = 'DIVIDENDE'
      AND (source = 'trade_republic' OR category IN ('Revenus passifs', 'Investissement'))
    `
  ).run();

  db.prepare(
    `
    UPDATE accounts
    SET cash_balance_cents = (
      opening_balance_cents + COALESCE((
        SELECT SUM(
          CASE
            WHEN transactions.direction = 'inflow' THEN transactions.amount_cents
            ELSE -transactions.amount_cents
          END
        )
        FROM transactions
        WHERE transactions.account_id = accounts.id
      ), 0)
    )
    WHERE institution = 'Trade Republic'
    `
  ).run();
}

function normalizeLinxeaManagementFees(): void {
  const db = getDb();

  db.prepare(
    `
    UPDATE transactions
    SET fees_cents = COALESCE((
      SELECT ABS(CAST(json_extract(import_rows.raw_json, '$.leg.amountCents') AS INTEGER))
      FROM import_rows
      WHERE import_rows.transaction_id = transactions.id
        AND json_valid(import_rows.raw_json)
      LIMIT 1
    ), fees_cents)
    WHERE source = 'linxea'
      AND category = 'Frais de gestion assurance-vie'
      AND fees_cents = 0
    `
  ).run();
}

function seedDefaultMarketData(): void {
  const db = getDb();
  const defaults = [
    ['FR0010315770', 'WLD.PA'],
    ['US02079K3059', 'GOOGL'],
    ['US0231351067', 'AMZN'],
    ['US0378331005', 'AAPL'],
    ['US0846707026', 'BRK-B'],
    ['US09247X1019', 'BLK'],
    ['US09857L1089', 'BKNG'],
    ['US11135F1012', 'AVGO'],
    ['US19260Q1076', 'COIN'],
    ['US2546871060', 'DIS'],
    ['US30303M1027', 'META'],
    ['US5949181045', 'MSFT'],
    ['US64110L1061', 'NFLX'],
    ['US67066G1040', 'NVDA'],
    ['US88160R1014', 'TSLA'],
    ['US8923561067', 'TSCO'],
    ['US92826C8394', 'V'],
    ['CNE100000296', '1211.HK'],
    ['FR0000120644', 'BN.PA'],
    ['FR0010221234', 'ETL.PA'],
    ['FR0000121014', 'MC.PA'],
    ['FR0011550193', 'ETZ.PA'],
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
