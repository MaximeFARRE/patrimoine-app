import type Database from 'better-sqlite3';

import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';
import { parseTrCsv } from './tr-parser';

export type TRPreviewRow = {
  date: string;
  type: ReturnType<typeof parseTrCsv>['rows'][number]['type'];
  rawIdentifier: string | null;
  name: string;
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
  feesCents: number;
  resolvedAssetSymbol: string | null;
  resolvedAssetId: number | null;
  willCreateAsset: boolean;
};

export type TRPreview = {
  parsed: number;
  skipped: number;
  skippedReasons: Record<string, number>;
  autoCreatedAssets: Array<{ rawIdentifier: string; name: string; currency: string }>;
  unknownAssets: Array<{ rawIdentifier: string; name: string }>;
  sample: TRPreviewRow[];
};

export type TRImportResult = TRPreview & {
  batchId: number;
  inserted: number;
  duplicates: number;
};

export function previewTrCsv(csv: string): TRPreview {
  migrateDatabase();
  return previewTrCsvWithDb(getDb(), csv);
}

export function previewTrCsvWithDb(db: Database.Database, csv: string): TRPreview {
  const parsed = parseTrCsv(csv);
  const assets = getExistingAssets(db);
  const aliases = getStoredAliases(db);

  const sample: TRPreviewRow[] = [];
  const unknownAssetsMap = new Map<string, string>();
  const autoCreatedAssetsMap = new Map<string, { name: string; currency: string }>();

  for (const row of parsed.rows) {
    const resolved = row.rawIdentifier
      ? resolveAsset(row.rawIdentifier, row.name, assets, aliases)
      : null;
    const willCreateAsset = !resolved && row.autoCreatableAsset;

    const previewRow: TRPreviewRow = {
      date: row.date,
      type: row.type,
      rawIdentifier: row.rawIdentifier,
      name: row.name,
      quantity: row.quantity,
      unitPriceCents: row.unitPriceCents,
      amountCents: row.amountCents,
      feesCents: row.feesCents,
      resolvedAssetSymbol: resolved ? resolved.symbol : null,
      resolvedAssetId: resolved ? resolved.id : null,
      willCreateAsset,
    };

    if (sample.length < 10) {
      sample.push(previewRow);
    }

    if (willCreateAsset && row.rawIdentifier) {
      autoCreatedAssetsMap.set(row.rawIdentifier, { name: row.name, currency: row.currency });
    } else if (row.rawIdentifier && !resolved) {
      unknownAssetsMap.set(row.rawIdentifier, row.name);
    }
  }

  const autoCreatedAssets = [...autoCreatedAssetsMap.entries()].map(
    ([rawIdentifier, { name, currency }]) => ({
      rawIdentifier,
      name,
      currency,
    })
  );
  const unknownAssets = [...unknownAssetsMap.entries()].map(([rawIdentifier, name]) => ({
    rawIdentifier,
    name,
  }));

  return {
    parsed: parsed.rows.length,
    skipped: parsed.skippedRows,
    skippedReasons: parsed.skippedReasons,
    autoCreatedAssets,
    unknownAssets,
    sample,
  };
}

export function importTrCsv(
  csv: string,
  assetMappings: Record<string, number>,
  filename: string | null = null,
  options: { personId?: number | null } = {}
): TRImportResult {
  migrateDatabase();
  return importTrCsvWithDb(getDb(), csv, assetMappings, filename, options);
}

export function importTrCsvWithDb(
  db: Database.Database,
  csv: string,
  assetMappings: Record<string, number>,
  filename: string | null = null,
  options: { personId?: number | null } = {}
): TRImportResult {
  const parsed = parseTrCsv(csv);
  const personId = resolveImportPerson(db, options.personId);
  const existingFingerprints = getExistingFingerprints(db);
  const batchId = createImportBatch(db, filename, parsed.rows.length);

  // 1. Insert new mappings in a transaction
  const insertMappings = db.transaction(() => {
    const insertAlias = db.prepare(`
      INSERT OR IGNORE INTO asset_aliases(raw_identifier, asset_id)
      VALUES (?, ?)
    `);
    for (const [rawIdentifier, assetId] of Object.entries(assetMappings)) {
      if (assetId) {
        insertAlias.run(rawIdentifier.toUpperCase(), assetId);
      }
    }
  });
  insertMappings();

  ensureAutoCreatedAssets(db, parsed.rows, assetMappings);

  // Reload assets and aliases after explicit mappings and automatic ISIN creation.
  const assets = getExistingAssets(db);
  const aliases = getStoredAliases(db);

  let insertedCount = 0;
  let duplicateCount = 0;

  const insert = db.transaction(() => {
    const insertImportRow = db.prepare(`
      INSERT INTO import_rows(import_batch_id, row_index, normalized_hash, raw_json, transaction_id)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertTransaction = db.prepare(`
      INSERT INTO transactions(
        account_id, person_id, booked_at, label, category, direction, amount_cents,
        transaction_type, asset_id, quantity, unit_price_cents, fees_cents, source, import_batch_id
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'trade_republic', ?)
    `);
    const insertResolvedAlias = db.prepare(`
      INSERT OR IGNORE INTO asset_aliases(raw_identifier, asset_id)
      VALUES (?, ?)
    `);

    const importedAccountIds = new Set<number>();

    parsed.rows.forEach((row, index) => {
      if (isCashMovement(row.type)) {
        if (existingFingerprints.has(row.fingerprint)) {
          duplicateCount += 1;
          return;
        }

        const accountId = ensureTrAccount(db, personId, row.accountName);
        importedAccountIds.add(accountId);
        const direction = row.type === 'CASH_OUT' ? 'outflow' : 'inflow';
        const category = row.type === 'INTERET' ? 'Revenus passifs' : 'Flux financiers';
        const label = buildCashLabel(row.type, row.name);

        const transaction = insertTransaction.run(
          accountId,
          personId,
          row.date,
          label,
          category,
          direction,
          row.amountCents,
          null,
          null,
          null,
          null,
          row.feesCents,
          batchId
        );

        insertImportRow.run(
          batchId,
          index,
          row.fingerprint,
          JSON.stringify(row.raw),
          Number(transaction.lastInsertRowid)
        );

        insertedCount += 1;
        return;
      }

      if (!row.rawIdentifier) {
        duplicateCount += 1;
        return;
      }

      // Resolve asset ID
      const resolved = resolveAsset(row.rawIdentifier, row.name, assets, aliases);
      const assetId = assetMappings[row.rawIdentifier] || (resolved ? resolved.id : null);

      if (!assetId) {
        // Can't import without resolved asset
        duplicateCount += 1;
        return;
      }

      insertResolvedAlias.run(row.rawIdentifier, assetId);

      if (existingFingerprints.has(row.fingerprint)) {
        duplicateCount += 1;
        return;
      }

      const accountId = ensureTrAccount(db, personId, row.accountName);
      importedAccountIds.add(accountId);
      const direction = row.type === 'ACHAT' ? 'outflow' : 'inflow';

      // Build a nice label
      const assetLabel = resolved?.name || row.name;
      let label = '';
      if (row.type === 'ACHAT') {
        label = `Achat ${row.quantity} ${assetLabel} @ ${(row.unitPriceCents / 100).toFixed(2)} EUR`;
      } else if (row.type === 'VENTE') {
        label = `Vente ${row.quantity} ${assetLabel} @ ${(row.unitPriceCents / 100).toFixed(2)} EUR`;
      } else {
        label = `Dividende ${assetLabel}`;
      }

      // Cash amount of the transaction
      // For ACHAT: cash outflow from account = total cost (unitPrice * qty + fees)
      // For VENTE: cash inflow to account = net revenue (unitPrice * qty - fees)
      // For DIVIDENDE: cash inflow = amountCents
      let cashAmountCents = row.amountCents;
      if (row.type === 'ACHAT') {
        cashAmountCents = Math.max(
          row.amountCents,
          Math.round(row.quantity * row.unitPriceCents + row.feesCents)
        );
      } else if (row.type === 'VENTE') {
        cashAmountCents = Math.max(
          row.amountCents,
          0,
          Math.round(row.quantity * row.unitPriceCents - row.feesCents)
        );
      }

      const transaction = insertTransaction.run(
        accountId,
        personId,
        row.date,
        label,
        'Investissement',
        direction,
        cashAmountCents,
        row.type,
        assetId,
        row.quantity,
        row.unitPriceCents,
        row.feesCents,
        batchId
      );

      insertImportRow.run(
        batchId,
        index,
        row.fingerprint,
        JSON.stringify(row.raw),
        Number(transaction.lastInsertRowid)
      );

      insertedCount += 1;
    });

    for (const accountId of importedAccountIds) {
      refreshTradeRepublicCashBalance(db, accountId);
    }

    db.prepare('UPDATE import_batches SET row_count = ? WHERE id = ?').run(insertedCount, batchId);
  });

  insert();

  // Generate preview of what we parsed
  const preview = previewTrCsvWithDb(db, csv);

  return {
    ...preview,
    batchId,
    inserted: insertedCount,
    duplicates: duplicateCount,
  };
}

function ensureAutoCreatedAssets(
  db: Database.Database,
  rows: ReturnType<typeof parseTrCsv>['rows'],
  assetMappings: Record<string, number>
) {
  const createAssets = db.transaction(() => {
    let assets = getExistingAssets(db);
    let aliases = getStoredAliases(db);
    const insertAsset = db.prepare(`
      INSERT OR IGNORE INTO assets(symbol, name, asset_type, currency)
      VALUES (?, ?, ?, ?)
    `);
    const insertAlias = db.prepare(`
      INSERT OR IGNORE INTO asset_aliases(raw_identifier, asset_id)
      VALUES (?, ?)
    `);

    for (const row of rows) {
      if (
        !row.autoCreatableAsset ||
        !row.rawIdentifier ||
        assetMappings[row.rawIdentifier] ||
        resolveAsset(row.rawIdentifier, row.name, assets, aliases)
      ) {
        continue;
      }

      insertAsset.run(row.rawIdentifier, row.name, inferAssetType(row.name), row.currency);
      const asset = db.prepare('SELECT id FROM assets WHERE symbol = ?').get(row.rawIdentifier) as
        | { id: number }
        | undefined;

      if (asset) {
        insertAlias.run(row.rawIdentifier, asset.id);
        assets = getExistingAssets(db);
        aliases = getStoredAliases(db);
      }
    }
  });

  createAssets();
}

function inferAssetType(name: string): string {
  const normalized = name.toLowerCase();
  if (
    normalized.includes('crypto') ||
    normalized.includes('bitcoin') ||
    normalized.includes('ethereum')
  ) {
    return 'crypto';
  }
  if (
    normalized.includes('etf') ||
    normalized.includes('msci') ||
    normalized.includes('ucits') ||
    normalized.includes('stoxx') ||
    normalized.includes('s&p')
  ) {
    return 'etf';
  }
  return 'action';
}

function isCashMovement(type: ReturnType<typeof parseTrCsv>['rows'][number]['type']): boolean {
  return type === 'CASH_IN' || type === 'CASH_OUT' || type === 'INTERET';
}

function buildCashLabel(
  type: ReturnType<typeof parseTrCsv>['rows'][number]['type'],
  name: string
): string {
  if (type === 'INTERET') {
    return `Intérêts Trade Republic - ${name}`;
  }
  if (type === 'CASH_OUT') {
    return `Sortie espèces Trade Republic - ${name}`;
  }
  return `Entrée espèces Trade Republic - ${name}`;
}

function refreshTradeRepublicCashBalance(db: Database.Database, accountId: number): void {
  db.prepare(
    `
    UPDATE accounts
    SET cash_balance_cents = (
      opening_balance_cents + COALESCE((
        SELECT SUM(
          CASE
            WHEN direction = 'inflow' THEN amount_cents
            ELSE -amount_cents
          END
        )
        FROM transactions
        WHERE account_id = accounts.id
      ), 0)
    )
    WHERE id = ? AND institution = 'Trade Republic'
    `
  ).run(accountId);
}

function resolveAsset(
  rawIdentifier: string,
  name: string,
  assets: Array<{ id: number; symbol: string; name: string }>,
  aliases: Map<string, number>
): { id: number; symbol: string; name: string } | null {
  const cleanId = rawIdentifier.toUpperCase().trim();

  // 1. Direct match by symbol
  const direct = assets.find((a) => a.symbol.toUpperCase() === cleanId);
  if (direct) return direct;

  // 2. Alias match
  const aliasAssetId = aliases.get(cleanId);
  if (aliasAssetId) {
    const aliasAsset = assets.find((a) => a.id === aliasAssetId);
    if (aliasAsset) return aliasAsset;
  }

  const normalizedName = normalizeAssetName(name);
  const nameMatch = assets.find((asset) => {
    const assetName = normalizeAssetName(asset.name);
    return (
      normalizedName.length > 0 &&
      assetName.length > 0 &&
      (assetName === normalizedName ||
        assetName.includes(normalizedName) ||
        normalizedName.includes(assetName))
    );
  });
  if (nameMatch) return nameMatch;

  return null;
}

function normalizeAssetName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\b(inc|corp|sa|se|ag|plc|ltd|nv|spa|class|a|b)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function resolveImportPerson(db: Database.Database, requestedPersonId?: number | null): number {
  if (requestedPersonId) {
    const requested = db.prepare('SELECT id FROM persons WHERE id = ?').get(requestedPersonId) as
      | { id: number }
      | undefined;

    if (requested) {
      return requested.id;
    }
  }

  const existingTradeRepublicAccount = db
    .prepare(
      `
      SELECT person_id AS personId
      FROM accounts
      WHERE institution = 'Trade Republic' OR name LIKE 'Trade Republic%'
      ORDER BY id
      LIMIT 1
      `
    )
    .get() as { personId: number } | undefined;

  if (existingTradeRepublicAccount) {
    return existingTradeRepublicAccount.personId;
  }

  const nonDemo = db
    .prepare(
      "SELECT id FROM persons WHERE lower(display_name) NOT LIKE '%demo%' ORDER BY display_name, id LIMIT 1"
    )
    .get() as { id: number } | undefined;

  if (nonDemo) {
    return nonDemo.id;
  }

  const existing = db.prepare('SELECT id FROM persons ORDER BY id LIMIT 1').get() as
    | { id: number }
    | undefined;

  if (existing) {
    return existing.id;
  }

  const created = db.prepare("INSERT INTO persons(display_name) VALUES ('Famille')").run();
  return Number(created.lastInsertRowid);
}

function ensureTrAccount(
  db: Database.Database,
  personId: number,
  accountName: string | null = null
): number {
  const name = accountName ?? 'Trade Republic CTO';
  const existing = db
    .prepare('SELECT id FROM accounts WHERE person_id = ? AND name = ?')
    .get(personId, name) as { id: number } | undefined;

  if (existing) {
    return existing.id;
  }

  const created = db
    .prepare(
      `
      INSERT INTO accounts(person_id, name, account_type, currency, institution)
      VALUES (?, ?, 'brokerage', 'EUR', 'Trade Republic')
    `
    )
    .run(personId, name);

  return Number(created.lastInsertRowid);
}

function createImportBatch(
  db: Database.Database,
  filename: string | null,
  parsedRows: number
): number {
  const batch = db
    .prepare(
      "INSERT INTO import_batches(source, original_filename, row_count, status) VALUES ('trade_republic', ?, ?, 'committed')"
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

function getExistingAssets(
  db: Database.Database
): Array<{ id: number; symbol: string; name: string }> {
  return db.prepare('SELECT id, symbol, name FROM assets ORDER BY symbol').all() as Array<{
    id: number;
    symbol: string;
    name: string;
  }>;
}

function getStoredAliases(db: Database.Database): Map<string, number> {
  const rows = db.prepare('SELECT raw_identifier, asset_id FROM asset_aliases').all() as Array<{
    raw_identifier: string;
    asset_id: number;
  }>;

  return new Map(rows.map((row) => [row.raw_identifier.toUpperCase(), row.asset_id]));
}
