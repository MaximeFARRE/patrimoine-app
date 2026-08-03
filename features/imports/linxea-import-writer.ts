import type Database from 'better-sqlite3';

import type { LinxeaDocument, LinxeaNormalizedTransaction } from './linxea-import-types';

export function createLinxeaImportBatch(
  db: Database.Database,
  filename: string,
  rowCount: number
): number {
  const result = db
    .prepare(
      `
      INSERT INTO import_batches(source, original_filename, row_count, status)
      VALUES ('linxea', ?, ?, 'committed')
      `
    )
    .run(filename, rowCount);
  return Number(result.lastInsertRowid);
}

export function prepareLinxeaAccount(db: Database.Database, accountId: number): void {
  db.prepare(
    `
    UPDATE accounts
    SET account_type = 'life_insurance',
        institution = COALESCE(institution, 'Linxea / Spirica'),
        cash_balance_cents = NULL
    WHERE id = ?
    `
  ).run(accountId);
}

export function upsertLinxeaPrices(
  db: Database.Database,
  document: LinxeaDocument,
  assetIds: Map<string, number>
): void {
  const upsert = db.prepare(
    `
    INSERT INTO prices(asset_id, date, price_cents, currency, source)
    VALUES (?, ?, ?, 'EUR', 'linxea')
    ON CONFLICT(asset_id, date) DO UPDATE SET
      price_cents = excluded.price_cents,
      currency = excluded.currency,
      source = excluded.source
    `
  );

  for (const operation of document.operations) {
    for (const leg of operation.legs) {
      const assetId = assetIds.get(leg.symbol);
      if (assetId) upsert.run(assetId, leg.priceDate, leg.unitPriceCents ?? 100);
    }
  }

  for (const position of document.positions) {
    const assetId = assetIds.get(position.symbol);
    if (assetId) upsert.run(assetId, position.priceDate, position.unitPriceCents);
  }
}

export function insertLinxeaTransactions(
  db: Database.Database,
  transactions: LinxeaNormalizedTransaction[],
  assetIds: Map<string, number>,
  existingFingerprints: Set<string>,
  accountId: number,
  personId: number,
  batchId: number
): { inserted: number; duplicates: number } {
  const insertTransaction = db.prepare(
    `
    INSERT INTO transactions(
      account_id, person_id, booked_at, label, category, direction, amount_cents,
      transaction_type, asset_id, quantity, unit_price_cents, fees_cents, source,
      import_batch_id, is_excluded_from_cashflow
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'linxea', ?, 1)
    `
  );
  const insertImportRow = db.prepare(
    `
    INSERT INTO import_rows(import_batch_id, row_index, normalized_hash, raw_json, transaction_id)
    VALUES (?, ?, ?, ?, ?)
    `
  );
  let inserted = 0;
  let duplicates = 0;

  transactions.forEach((item, index) => {
    if (existingFingerprints.has(item.fingerprint)) {
      duplicates += 1;
      return;
    }

    const assetId = item.symbol ? assetIds.get(item.symbol) : null;
    if (item.symbol && !assetId) {
      throw new Error(`Support Linxea non résolu : ${item.symbol}`);
    }

    const result = insertTransaction.run(
      accountId,
      personId,
      item.date,
      item.label,
      item.category,
      item.direction,
      item.amountCents,
      item.transactionType,
      assetId,
      item.quantity,
      item.unitPriceCents,
      item.feesCents,
      batchId
    );
    insertImportRow.run(
      batchId,
      index,
      item.fingerprint,
      JSON.stringify(item.raw),
      Number(result.lastInsertRowid)
    );
    inserted += 1;
  });

  db.prepare('UPDATE import_batches SET row_count = ? WHERE id = ?').run(inserted, batchId);
  return { inserted, duplicates };
}
