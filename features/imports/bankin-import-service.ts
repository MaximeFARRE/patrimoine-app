import type Database from 'better-sqlite3';

import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';

import { parseBankinCsv, type BankinParseResult, type BankinTransaction } from './bankin-parser';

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

export function previewBankinCsv(csv: string): BankinPreview {
  const parsed = parseBankinCsv(csv);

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

export function importBankinCsvWithDb(
  db: Database.Database,
  csv: string,
  filename: string | null = null
): BankinImportResult {
  const parsed = parseBankinCsv(csv);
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
  const rows = db.prepare('SELECT normalized_hash FROM import_rows').all() as Array<{
    normalized_hash: string;
  }>;
  return new Set(rows.map((row) => row.normalized_hash));
}
