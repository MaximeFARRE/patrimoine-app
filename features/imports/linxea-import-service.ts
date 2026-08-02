import type Database from 'better-sqlite3';

import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';
import {
  ensureLinxeaAssets,
  getActiveImportFingerprints,
  getLinxeaExistingAccounts,
  getMappedLinxeaAccountId,
  resolveLinxeaAccount,
  resolveLinxeaPerson,
  saveLinxeaAccountMapping,
} from './linxea-import-db';
import type {
  LinxeaDocument,
  LinxeaImportDecision,
  LinxeaImportResult,
  LinxeaPreview,
} from './linxea-import-types';
import {
  createLinxeaImportBatch,
  insertLinxeaTransactions,
  prepareLinxeaAccount,
  upsertLinxeaPrices,
} from './linxea-import-writer';
import { parseLinxeaPdf } from './linxea-parser';
import { buildLinxeaTransactions } from './linxea-transaction-builder';

export type LinxeaImportOptions = { personId?: number | null };

export async function previewLinxeaPdf(
  buffer: Buffer,
  options: LinxeaImportOptions = {}
): Promise<LinxeaPreview> {
  migrateDatabase();
  return previewLinxeaDocumentWithDb(getDb(), await parseLinxeaPdf(buffer), options);
}

export async function importLinxeaPdf(
  buffer: Buffer,
  filename: string,
  decision: LinxeaImportDecision,
  options: LinxeaImportOptions = {}
): Promise<LinxeaImportResult> {
  migrateDatabase();
  return importLinxeaDocumentWithDb(
    getDb(),
    await parseLinxeaPdf(buffer),
    filename,
    decision,
    options
  );
}

export function previewLinxeaDocumentWithDb(
  db: Database.Database,
  document: LinxeaDocument,
  options: LinxeaImportOptions = {}
): LinxeaPreview {
  const transactions = buildLinxeaTransactions(document);
  const existingFingerprints = getActiveImportFingerprints(db);
  const personId = options.personId ?? null;

  return {
    ...document,
    transactionCount: transactions.length,
    duplicateCount: transactions.filter((item) => existingFingerprints.has(item.fingerprint))
      .length,
    mappedAccountId: getMappedLinxeaAccountId(db, document.contractNumber, personId),
    existingAccounts: getLinxeaExistingAccounts(db, personId),
  };
}

export function importLinxeaDocumentWithDb(
  db: Database.Database,
  document: LinxeaDocument,
  filename: string,
  decision: LinxeaImportDecision,
  options: LinxeaImportOptions = {}
): LinxeaImportResult {
  const preview = previewLinxeaDocumentWithDb(db, document, options);
  const transactions = buildLinxeaTransactions(document);
  const mappedAccountId = decision.accountId ?? preview.mappedAccountId;
  const effectiveDecision: LinxeaImportDecision = mappedAccountId
    ? { action: 'map', accountId: mappedAccountId }
    : { action: 'create', accountName: decision.accountName };
  const personId = resolveImportPersonId(db, options.personId ?? null, mappedAccountId);

  const imported = db.transaction(() => {
    const accountId = resolveLinxeaAccount(db, document, personId, effectiveDecision);
    prepareLinxeaAccount(db, accountId);
    saveLinxeaAccountMapping(db, document, accountId);

    const assetIds = ensureLinxeaAssets(db, document);
    upsertLinxeaPrices(db, document, assetIds);
    const batchId = createLinxeaImportBatch(db, filename, transactions.length);
    const counts = insertLinxeaTransactions(
      db,
      transactions,
      assetIds,
      getActiveImportFingerprints(db),
      accountId,
      personId,
      batchId
    );
    return { accountId, batchId, ...counts };
  })();

  return {
    ...preview,
    batchId: imported.batchId,
    inserted: imported.inserted,
    duplicates: imported.duplicates,
    mappedAccountId: imported.accountId,
  };
}

function resolveImportPersonId(
  db: Database.Database,
  requestedPersonId: number | null,
  accountId: number | null
): number {
  if (accountId) {
    const account = db.prepare('SELECT person_id FROM accounts WHERE id = ?').get(accountId) as
      | { person_id: number }
      | undefined;
    if (account) return account.person_id;
  }
  return resolveLinxeaPerson(db, requestedPersonId);
}
