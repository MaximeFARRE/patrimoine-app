import type Database from 'better-sqlite3';

import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';

import {
  parseBankinCsv,
  type BankinCategoryMapping,
  type BankinParseResult,
  type BankinTransaction,
} from './bankin-parser';

export type BankinPreview = {
  parsed: number;
  skipped: number;
  accounts: string[];
  categories: string[];
  sample: BankinTransaction[];
};

export type BankinImportResult = BankinPreview & {
  batchId: number;
  inserted: number;
  duplicates: number;
};

export type BankinRollbackResult = {
  batchId: number;
  deletedTransactions: number;
};

export function previewBankinCsv(csv: string): BankinPreview {
  migrateDatabase();
  return previewBankinCsvWithDb(getDb(), csv);
}

export function previewBankinCsvWithDb(db: Database.Database, csv: string): BankinPreview {
  const parsed = parseBankinCsv(csv, getBankinCategoryMappings(db));

  return {
    parsed: parsed.rows.length,
    skipped: parsed.skippedRows,
    accounts: parsed.accounts,
    categories: parsed.categories,
    sample: parsed.rows.slice(0, 10),
  };
}

export function importBankinCsv(csv: string, filename: string | null = null): BankinImportResult {
  migrateDatabase();
  return importBankinCsvWithDb(getDb(), csv, filename);
}

export function rollbackImportBatch(batchId: number): BankinRollbackResult {
  migrateDatabase();
  return rollbackImportBatchWithDb(getDb(), batchId);
}

export function importBankinCsvWithDb(
  db: Database.Database,
  csv: string,
  filename: string | null = null
): BankinImportResult {
  const parsed = parseBankinCsv(csv, getBankinCategoryMappings(db));
  const personId = ensureDefaultPerson(db);
  const existingFingerprints = getExistingFingerprints(db);
  const importRows = parsed.rows.filter((row) => !existingFingerprints.has(row.fingerprint));
  const batchId = createImportBatch(db, filename, parsed.rows.length);

  const insert = db.transaction(() => {
    const insertImportRow = db.prepare(`
      INSERT INTO import_rows(import_batch_id, row_index, normalized_hash, raw_json, transaction_id)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertTransaction = db.prepare(`
      INSERT INTO transactions(account_id, person_id, booked_at, label, category, direction, amount_cents, source, import_batch_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'bankin', ?)
    `);

    importRows.forEach((row, index) => {
      const accountId = ensureBankinAccount(db, personId, row.accountName);
      const transaction = insertTransaction.run(
        accountId,
        personId,
        row.date,
        row.description || row.finalCategory,
        row.finalCategory,
        row.direction,
        row.amountCents,
        batchId
      );

      insertImportRow.run(
        batchId,
        index,
        row.fingerprint,
        JSON.stringify(row.raw),
        Number(transaction.lastInsertRowid)
      );
    });

    db.prepare('UPDATE import_batches SET row_count = ? WHERE id = ?').run(
      importRows.length,
      batchId
    );
  });

  insert();

  return {
    ...toPreview(parsed),
    batchId,
    inserted: importRows.length,
    duplicates: parsed.rows.length - importRows.length,
  };
}

export function rollbackImportBatchWithDb(
  db: Database.Database,
  batchId: number
): BankinRollbackResult {
  const batch = db.prepare('SELECT id, status FROM import_batches WHERE id = ?').get(batchId) as
    | { id: number; status: string }
    | undefined;

  if (!batch) {
    throw new Error('Import introuvable.');
  }

  if (batch.status === 'rolled_back') {
    throw new Error('Import deja annule.');
  }

  const rollback = db.transaction(() => {
    const deletedTransactions = db
      .prepare('DELETE FROM transactions WHERE import_batch_id = ?')
      .run(batchId).changes;

    db.prepare('UPDATE import_rows SET transaction_id = NULL WHERE import_batch_id = ?').run(
      batchId
    );
    db.prepare("UPDATE import_batches SET status = 'rolled_back' WHERE id = ?").run(batchId);

    return deletedTransactions;
  });

  return {
    batchId,
    deletedTransactions: rollback(),
  };
}

function toPreview(parsed: BankinParseResult): BankinPreview {
  return {
    parsed: parsed.rows.length,
    skipped: parsed.skippedRows,
    accounts: parsed.accounts,
    categories: parsed.categories,
    sample: parsed.rows.slice(0, 10),
  };
}

function ensureDefaultPerson(db: Database.Database): number {
  const existing = db.prepare('SELECT id FROM persons ORDER BY id LIMIT 1').get() as
    | { id: number }
    | undefined;

  if (existing) {
    return existing.id;
  }

  const created = db.prepare("INSERT INTO persons(display_name) VALUES ('Famille')").run();
  return Number(created.lastInsertRowid);
}

function ensureBankinAccount(db: Database.Database, personId: number, accountName: string): number {
  const existing = db
    .prepare('SELECT id FROM accounts WHERE person_id = ? AND name = ?')
    .get(personId, accountName) as { id: number } | undefined;

  if (existing) {
    return existing.id;
  }

  const created = db
    .prepare(
      `
      INSERT INTO accounts(person_id, name, account_type, currency, institution)
      VALUES (?, ?, 'checking', 'EUR', 'Bankin')
    `
    )
    .run(personId, accountName);

  return Number(created.lastInsertRowid);
}

function createImportBatch(
  db: Database.Database,
  filename: string | null,
  parsedRows: number
): number {
  const batch = db
    .prepare(
      "INSERT INTO import_batches(source, original_filename, row_count, status) VALUES ('bankin', ?, ?, 'committed')"
    )
    .run(filename, parsedRows);

  return Number(batch.lastInsertRowid);
}

function getExistingFingerprints(db: Database.Database): Set<string> {
  const rows = db
    .prepare(
      `
      SELECT import_rows.normalized_hash
      FROM import_rows
      JOIN import_batches ON import_batches.id = import_rows.import_batch_id
      WHERE import_batches.status != 'rolled_back'
    `
    )
    .all() as Array<{
    normalized_hash: string;
  }>;
  return new Set(rows.map((row) => row.normalized_hash));
}

function getBankinCategoryMappings(db: Database.Database): BankinCategoryMapping[] {
  const rows = db
    .prepare(
      `
      SELECT source_category, source_parent_category, target_category
      FROM category_mappings
      WHERE source = 'bankin'
      ORDER BY source_parent_category, source_category
    `
    )
    .all() as Array<{
    source_category: string;
    source_parent_category: string;
    target_category: string;
  }>;

  return rows.map((row) => ({
    sourceCategory: row.source_category,
    sourceParentCategory: row.source_parent_category,
    targetCategory: row.target_category,
  }));
}
