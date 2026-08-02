import type Database from 'better-sqlite3';

import {
  LINXEA_FUND_EURO_SYMBOL,
  type LinxeaAccountOption,
  type LinxeaDocument,
  type LinxeaImportDecision,
} from './linxea-import-types';

export function getLinxeaExistingAccounts(
  db: Database.Database,
  personId: number | null
): LinxeaAccountOption[] {
  const where = personId ? 'WHERE accounts.person_id = ?' : '';
  return db
    .prepare(
      `
      SELECT accounts.id, persons.display_name AS personName, accounts.name,
        accounts.institution, accounts.account_type AS accountType
      FROM accounts
      JOIN persons ON persons.id = accounts.person_id
      ${where}
      ORDER BY persons.display_name, accounts.name
      `
    )
    .all(...(personId ? [personId] : [])) as LinxeaAccountOption[];
}

export function getMappedLinxeaAccountId(
  db: Database.Database,
  contractNumber: string,
  personId: number | null
): number | null {
  const row = db
    .prepare(
      `
      SELECT accounts.id
      FROM external_account_mappings
      JOIN accounts ON accounts.id = external_account_mappings.account_id
      WHERE external_account_mappings.source = 'linxea'
        AND external_account_mappings.source_account_id = ?
        AND (? IS NULL OR accounts.person_id = ?)
      `
    )
    .get(contractNumber, personId, personId) as { id: number } | undefined;
  return row?.id ?? null;
}

export function getActiveImportFingerprints(db: Database.Database): Set<string> {
  const rows = db
    .prepare(
      `
      SELECT import_rows.normalized_hash
      FROM import_rows
      JOIN import_batches ON import_batches.id = import_rows.import_batch_id
      WHERE import_batches.status != 'rolled_back'
      `
    )
    .all() as Array<{ normalized_hash: string }>;
  return new Set(rows.map((row) => row.normalized_hash));
}

export function resolveLinxeaPerson(db: Database.Database, personId: number | null): number {
  const existing = personId
    ? (db.prepare('SELECT id FROM persons WHERE id = ?').get(personId) as
        | { id: number }
        | undefined)
    : (db.prepare('SELECT id FROM persons ORDER BY id LIMIT 1').get() as
        | { id: number }
        | undefined);
  if (existing) return existing.id;

  const created = db.prepare('INSERT INTO persons(display_name) VALUES (?)').run('Famille');
  return Number(created.lastInsertRowid);
}

export function resolveLinxeaAccount(
  db: Database.Database,
  document: LinxeaDocument,
  personId: number,
  decision: LinxeaImportDecision
): number {
  if (decision.action === 'map' && decision.accountId) {
    const account = db
      .prepare('SELECT id FROM accounts WHERE id = ? AND person_id = ?')
      .get(decision.accountId, personId) as { id: number } | undefined;
    if (!account) throw new Error('Compte Linxea cible introuvable.');
    return account.id;
  }

  const created = db
    .prepare(
      `
      INSERT INTO accounts(person_id, name, account_type, currency, institution)
      VALUES (?, ?, 'life_insurance', 'EUR', 'Linxea / Spirica')
      `
    )
    .run(personId, decision.accountName?.trim() || document.contractName);
  return Number(created.lastInsertRowid);
}

export function saveLinxeaAccountMapping(
  db: Database.Database,
  document: LinxeaDocument,
  accountId: number
): void {
  db.prepare(
    `
    INSERT INTO external_account_mappings(
      source, source_account_id, account_id, source_account_name, currency
    ) VALUES ('linxea', ?, ?, ?, 'EUR')
    ON CONFLICT(source, source_account_id) DO UPDATE SET
      account_id = excluded.account_id,
      source_account_name = excluded.source_account_name
    `
  ).run(document.contractNumber, accountId, document.contractName);
}

export function ensureLinxeaAssets(
  db: Database.Database,
  document: LinxeaDocument
): Map<string, number> {
  const select = db.prepare('SELECT id FROM assets WHERE symbol = ?');
  const insert = db.prepare(
    "INSERT INTO assets(symbol, name, asset_type, currency) VALUES (?, ?, ?, 'EUR')"
  );
  const assetIds = new Map<string, number>();
  const supports = new Map(document.positions.map((position) => [position.symbol, position.name]));

  for (const operation of document.operations) {
    for (const leg of operation.legs) {
      supports.set(leg.symbol, leg.supportName);
    }
  }

  for (const [symbol, name] of supports) {
    const existing = select.get(symbol) as { id: number } | undefined;
    const id = existing
      ? existing.id
      : Number(
          insert.run(symbol, name, symbol === LINXEA_FUND_EURO_SYMBOL ? 'cash_equivalent' : 'autre')
            .lastInsertRowid
        );
    assetIds.set(symbol, id);
  }
  return assetIds;
}
