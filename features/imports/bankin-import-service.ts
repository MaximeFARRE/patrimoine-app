import type Database from 'better-sqlite3';
import { applySharingRulesToTransactionWithDb } from '../sharing/service';

import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';

import {
  parseBankinCsv,
  parseBankinFile,
  type BankinCategoryMapping,
  type BankinParseResult,
  type BankinTransaction,
} from './bankin-parser';

export type BankinAccountDecision = {
  action: 'create' | 'map' | 'ignore';
  accountId?: number;
  accountName?: string;
  accountType?: string;
  institution?: string;
  currency?: string;
};

export type BankinImportDecisions = {
  accounts?: Record<string, BankinAccountDecision>;
  categories?: Record<string, string>;
  acceptTransferGroups?: string[];
};

type BankinImportOptions = {
  personId?: number | null;
};

export type BankinAccountCandidate = {
  key: string;
  sourceAccountId: string | null;
  accountName: string;
  accountType: string | null;
  currency: string;
  balanceCents: number | null;
  transactionCount: number;
  mappedAccountId: number | null;
  mappedAccountName: string | null;
  defaultAction: 'create' | 'map';
};

export type BankinExistingAccount = {
  id: number;
  personId: number;
  personName: string;
  name: string;
  institution: string | null;
  currency: string;
  accountType: string;
};

export type BankinCategoryCandidate = {
  key: string;
  sourceCategoryId: string | null;
  sourceParentCategory: string;
  sourceCategory: string;
  targetCategory: string;
  automaticCategory: string;
  sankeyGroup: string;
  transactionCount: number;
  amountCents: number;
  isExcludedFromCashflow: boolean;
};

export type BankinDuplicateCandidate = {
  kind: 'certain' | 'probable';
  reason: string;
  transactionIds: string[];
  count: number;
  sample: BankinTransaction[];
};

export type BankinTransferCandidate = {
  groupId: string;
  kind: 'internal_transfer' | 'investment_flow';
  confidence: 'high' | 'medium';
  transactionIds: string[];
  amountCents: number;
  sample: BankinTransaction[];
};

export type BankinPreview = {
  parsed: number;
  skipped: number;
  accounts: string[];
  categories: string[];
  sample: BankinTransaction[];
  summary: {
    format: 'csv' | 'json';
    source: 'bankin';
    fromDate: string | null;
    toDate: string | null;
    accountCount: number;
    categoryCount: number;
    transactionCount: number;
    currencyCount: number;
    certainDuplicateCount: number;
    probableDuplicateCount: number;
    transferCandidateCount: number;
  };
  accountCandidates: BankinAccountCandidate[];
  existingAccounts: BankinExistingAccount[];
  categoryCandidates: BankinCategoryCandidate[];
  duplicateCandidates: BankinDuplicateCandidate[];
  transferCandidates: BankinTransferCandidate[];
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

export function previewBankinCsv(csv: string, options: BankinImportOptions = {}): BankinPreview {
  migrateDatabase();
  return previewBankinContentWithDb(getDb(), csv, options);
}

export function previewBankinCsvWithDb(
  db: Database.Database,
  csv: string,
  options: BankinImportOptions = {}
): BankinPreview {
  const parsed = parseBankinCsv(csv, getBankinCategoryMappings(db));
  return toPreview(db, parsed, options);
}

export function previewBankinContentWithDb(
  db: Database.Database,
  content: string,
  options: BankinImportOptions = {}
): BankinPreview {
  const parsed = parseBankinFile(content, getBankinCategoryMappings(db));

  return toPreview(db, parsed, options);
}

export function importBankinCsv(
  csv: string,
  filename: string | null = null,
  decisions: BankinImportDecisions = {},
  options: BankinImportOptions = {}
): BankinImportResult {
  migrateDatabase();
  return importBankinContentWithDb(getDb(), csv, filename, decisions, options);
}

export function rollbackImportBatch(batchId: number): BankinRollbackResult {
  migrateDatabase();
  return rollbackImportBatchWithDb(getDb(), batchId);
}

export function importBankinCsvWithDb(
  db: Database.Database,
  csv: string,
  filename: string | null = null,
  decisions: BankinImportDecisions = {},
  options: BankinImportOptions = {}
): BankinImportResult {
  const parsed = parseBankinCsv(csv, getBankinCategoryMappings(db));
  return importParsedBankinWithDb(db, parsed, filename, decisions, options);
}

export function importBankinContentWithDb(
  db: Database.Database,
  content: string,
  filename: string | null = null,
  decisions: BankinImportDecisions = {},
  options: { personId?: number | null } = {}
): BankinImportResult {
  const parsed = parseBankinFile(content, getBankinCategoryMappings(db));
  return importParsedBankinWithDb(db, parsed, filename, decisions, options);
}

function resolveImportPerson(db: Database.Database, requestedPersonId?: number | null): number {
  if (requestedPersonId !== null && requestedPersonId !== undefined) {
    const requested = db.prepare('SELECT id FROM persons WHERE id = ?').get(requestedPersonId) as
      | { id: number }
      | undefined;

    if (requested) {
      return requested.id;
    }

    throw new Error("La personne sélectionnée pour l'import n'existe plus.");
  }

  return ensureDefaultPerson(db);
}

function resolvePreviewPersonId(
  db: Database.Database,
  requestedPersonId?: number | null
): number | null {
  if (requestedPersonId === null || requestedPersonId === undefined) {
    return null;
  }

  const requested = db.prepare('SELECT id FROM persons WHERE id = ?').get(requestedPersonId) as
    | { id: number }
    | undefined;

  if (!requested) {
    throw new Error("La personne sélectionnée pour l'import n'existe plus.");
  }

  return requested.id;
}

function importParsedBankinWithDb(
  db: Database.Database,
  parsed: BankinParseResult,
  filename: string | null,
  decisions: BankinImportDecisions,
  options: BankinImportOptions = {}
): BankinImportResult {
  const personId = resolveImportPerson(db, options.personId);
  validateAccountDecisions(db, personId, decisions.accounts ?? {});
  const existingFingerprints = getExistingFingerprints(db);
  const existingSourceIds = getExistingSourceTransactionIds(db);
  const ignoredAccountKeys = new Set(
    Object.entries(decisions.accounts ?? {})
      .filter(([, decision]) => decision.action === 'ignore')
      .map(([key]) => key)
  );
  const importRows = parsed.rows.filter((row) => {
    if (ignoredAccountKeys.has(accountDecisionKey(row))) {
      return false;
    }
    if (row.sourceTransactionId && existingSourceIds.has(row.sourceTransactionId)) {
      return false;
    }
    return !existingFingerprints.has(row.fingerprint);
  });
  const batchId = createImportBatch(db, filename, parsed.rows.length);
  const transferGroups = detectTransferCandidates(parsed.rows).filter((candidate) =>
    decisions.acceptTransferGroups?.includes(candidate.groupId)
  );
  const transferGroupByTransaction = new Map<string, string>();
  for (const group of transferGroups) {
    for (const transactionId of group.transactionIds) {
      transferGroupByTransaction.set(transactionId, group.groupId);
    }
  }

  const insert = db.transaction(() => {
    const insertImportRow = db.prepare(`
      INSERT INTO import_rows(
        import_batch_id, row_index, normalized_hash, raw_json, source_row_id,
        source_account_id, source_category_id, transaction_hash, status, transaction_id
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertTransaction = db.prepare(`
      INSERT INTO transactions(
        account_id, person_id, booked_at, label, category, direction, amount_cents, source,
        import_batch_id, is_internal_transfer, is_excluded_from_cashflow, transfer_group_id
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, 'bankin', ?, ?, ?, ?)
    `);

    upsertAccountMappings(db, personId, parsed, decisions);

    parsed.rows.forEach((row, index) => {
      const status = getRowStatus(row, existingSourceIds, existingFingerprints, ignoredAccountKeys);
      if (status !== 'imported') {
        insertImportRow.run(
          batchId,
          index,
          row.fingerprint,
          JSON.stringify(row.raw),
          row.sourceTransactionId,
          row.sourceAccountId,
          row.sourceCategoryId,
          row.transactionHash,
          status,
          null
        );
        return;
      }

      const accountId = ensureBankinAccount(db, personId, row, decisions.accounts ?? {});
      const category = decisions.categories?.[categoryDecisionKey(row)] ?? row.finalCategory;
      const transferGroupId =
        row.sourceTransactionId && transferGroupByTransaction.has(row.sourceTransactionId)
          ? transferGroupByTransaction.get(row.sourceTransactionId)!
          : null;
      const isInternalTransfer = row.isInternalTransfer || transferGroupId !== null;
      const transaction = insertTransaction.run(
        accountId,
        personId,
        row.date,
        row.description || category,
        category,
        row.direction,
        row.amountCents,
        batchId,
        isInternalTransfer ? 1 : 0,
        row.isExcludedFromCashflow || isInternalTransfer ? 1 : 0,
        transferGroupId
      );
      const transactionId = Number(transaction.lastInsertRowid);
      applySharingRulesToTransactionWithDb(db, transactionId);

      insertImportRow.run(
        batchId,
        index,
        row.fingerprint,
        JSON.stringify(row.raw),
        row.sourceTransactionId,
        row.sourceAccountId,
        row.sourceCategoryId,
        row.transactionHash,
        'imported',
        transactionId
      );
    });

    db.prepare('UPDATE import_batches SET row_count = ? WHERE id = ?').run(
      importRows.length,
      batchId
    );
  });

  insert();

  return {
    ...toPreview(db, parsed, { personId }),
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
    const affectedAccounts = db
      .prepare(
        'SELECT DISTINCT account_id AS accountId FROM transactions WHERE import_batch_id = ?'
      )
      .all(batchId) as Array<{ accountId: number }>;
    const deletedTransactions = db
      .prepare('DELETE FROM transactions WHERE import_batch_id = ?')
      .run(batchId).changes;

    db.prepare('UPDATE import_rows SET transaction_id = NULL WHERE import_batch_id = ?').run(
      batchId
    );
    db.prepare("UPDATE import_batches SET status = 'rolled_back' WHERE id = ?").run(batchId);

    const refreshBalance = db.prepare(`
      UPDATE accounts
      SET cash_balance_cents = opening_balance_cents + COALESCE((
        SELECT SUM(CASE WHEN direction = 'inflow' THEN amount_cents ELSE -amount_cents END)
        FROM transactions
        WHERE account_id = accounts.id
      ), 0)
      WHERE id = ?
    `);
    for (const account of affectedAccounts) {
      refreshBalance.run(account.accountId);
    }

    return deletedTransactions;
  });

  return {
    batchId,
    deletedTransactions: rollback(),
  };
}

function toPreview(
  db: Database.Database,
  parsed: BankinParseResult,
  options: BankinImportOptions = {}
): BankinPreview {
  const personId = resolvePreviewPersonId(db, options.personId);
  const duplicateCandidates = detectDuplicateCandidates(db, parsed.rows);
  const transferCandidates = detectTransferCandidates(parsed.rows);

  return {
    parsed: parsed.rows.length,
    skipped: parsed.skippedRows,
    accounts: parsed.accounts.map((account) => account.accountName),
    categories: parsed.categories,
    sample: parsed.rows.slice(0, 10),
    summary: {
      format: parsed.format,
      source: parsed.source,
      fromDate: parsed.fromDate,
      toDate: parsed.toDate,
      accountCount: parsed.accounts.length,
      categoryCount: parsed.sourceCategories.length,
      transactionCount: parsed.rows.length,
      currencyCount: new Set(parsed.rows.map((row) => row.currency)).size,
      certainDuplicateCount: duplicateCandidates
        .filter((candidate) => candidate.kind === 'certain')
        .reduce((sum, candidate) => sum + candidate.count, 0),
      probableDuplicateCount: duplicateCandidates
        .filter((candidate) => candidate.kind === 'probable')
        .reduce((sum, candidate) => sum + candidate.count, 0),
      transferCandidateCount: transferCandidates.length,
    },
    accountCandidates: buildAccountCandidates(db, parsed, personId),
    existingAccounts: getExistingAccounts(db, personId),
    categoryCandidates: buildCategoryCandidates(parsed),
    duplicateCandidates,
    transferCandidates,
  };
}

function getExistingAccounts(
  db: Database.Database,
  personId: number | null
): BankinExistingAccount[] {
  const where = personId === null ? '' : 'WHERE accounts.person_id = ?';
  const params = personId === null ? [] : [personId];

  return db
    .prepare(
      `
      SELECT
        accounts.id,
        accounts.person_id AS personId,
        persons.display_name AS personName,
        accounts.name,
        accounts.institution,
        accounts.currency,
        accounts.account_type AS accountType
      FROM accounts
      JOIN persons ON persons.id = accounts.person_id
      ${where}
      ORDER BY institution, name
    `
    )
    .all(...params) as BankinExistingAccount[];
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

function ensureBankinAccount(
  db: Database.Database,
  personId: number,
  row: BankinTransaction,
  accountDecisions: Record<string, BankinAccountDecision>
): number {
  const decision = accountDecisions[accountDecisionKey(row)];

  if (decision?.action === 'map' && decision.accountId) {
    return getScopedAccountId(db, personId, decision.accountId);
  }

  if (row.sourceAccountId) {
    const mapped = db
      .prepare(
        `
        SELECT external_account_mappings.account_id
        FROM external_account_mappings
        JOIN accounts ON accounts.id = external_account_mappings.account_id
        WHERE external_account_mappings.source = 'bankin'
          AND external_account_mappings.source_account_id = ?
          AND accounts.person_id = ?
        `
      )
      .get(row.sourceAccountId, personId) as { account_id: number } | undefined;
    if (mapped) {
      return mapped.account_id;
    }
  }

  const accountName = decision?.accountName?.trim() || row.accountName;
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
      VALUES (?, ?, ?, ?, ?)
    `
    )
    .run(
      personId,
      accountName,
      decision?.accountType || 'checking',
      decision?.currency || row.currency || 'EUR',
      decision?.institution || 'Bankin'
    );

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

function getExistingSourceTransactionIds(db: Database.Database): Set<string> {
  const rows = db
    .prepare(
      `
      SELECT import_rows.source_row_id
      FROM import_rows
      JOIN import_batches ON import_batches.id = import_rows.import_batch_id
      WHERE import_batches.status != 'rolled_back'
        AND import_rows.source_row_id IS NOT NULL
    `
    )
    .all() as Array<{ source_row_id: string }>;
  return new Set(rows.map((row) => row.source_row_id));
}

function getBankinCategoryMappings(db: Database.Database): BankinCategoryMapping[] {
  const rows = db
    .prepare(
      `
      SELECT source_category, source_parent_category, target_category
      , source_category_id
      FROM category_mappings
      WHERE source = 'bankin'
      ORDER BY source_parent_category, source_category
    `
    )
    .all() as Array<{
    source_category: string;
    source_parent_category: string;
    target_category: string;
    source_category_id: string | null;
  }>;

  return rows.map((row) => ({
    sourceCategory: row.source_category,
    sourceParentCategory: row.source_parent_category,
    targetCategory: row.target_category,
    sourceCategoryId: row.source_category_id,
  }));
}

function buildAccountCandidates(
  db: Database.Database,
  parsed: BankinParseResult,
  personId: number | null
): BankinAccountCandidate[] {
  const transactionCounts = new Map<string, number>();
  for (const row of parsed.rows) {
    const key = accountDecisionKey(row);
    transactionCounts.set(key, (transactionCounts.get(key) ?? 0) + 1);
  }

  return parsed.accounts.map((account) => {
    const mappedQuery =
      personId === null
        ? `
        SELECT accounts.id, accounts.name
        FROM external_account_mappings
        JOIN accounts ON accounts.id = external_account_mappings.account_id
        WHERE external_account_mappings.source = 'bankin'
          AND external_account_mappings.source_account_id = ?
        `
        : `
        SELECT accounts.id, accounts.name
        FROM external_account_mappings
        JOIN accounts ON accounts.id = external_account_mappings.account_id
        WHERE external_account_mappings.source = 'bankin'
          AND external_account_mappings.source_account_id = ?
          AND accounts.person_id = ?
        `;
    const mappedParams =
      personId === null ? [account.sourceAccountId] : [account.sourceAccountId, personId];
    const mapped = db.prepare(mappedQuery).get(...mappedParams) as
      | { id: number; name: string }
      | undefined;

    return {
      key: account.sourceAccountId,
      sourceAccountId: account.sourceAccountId,
      accountName: account.accountName,
      accountType: account.accountType,
      currency: account.currency,
      balanceCents: account.balanceCents,
      transactionCount: transactionCounts.get(account.sourceAccountId) ?? 0,
      mappedAccountId: mapped?.id ?? null,
      mappedAccountName: mapped?.name ?? null,
      defaultAction: mapped ? 'map' : 'create',
    };
  });
}

function buildCategoryCandidates(parsed: BankinParseResult): BankinCategoryCandidate[] {
  const byKey = new Map<string, BankinCategoryCandidate>();

  for (const row of parsed.rows) {
    const key = categoryDecisionKey(row);
    const existing = byKey.get(key);

    if (existing) {
      existing.transactionCount += 1;
      existing.amountCents += row.amountCents;
      continue;
    }

    byKey.set(key, {
      key,
      sourceCategoryId: row.sourceCategoryId,
      sourceParentCategory: row.parentCategoryName,
      sourceCategory: row.categoryName,
      targetCategory: row.finalCategory,
      automaticCategory: row.finalCategory,
      sankeyGroup: row.sankeyGroup,
      transactionCount: 1,
      amountCents: row.amountCents,
      isExcludedFromCashflow: row.isExcludedFromCashflow,
    });
  }

  return [...byKey.values()].sort((a, b) => b.transactionCount - a.transactionCount);
}

function detectDuplicateCandidates(
  db: Database.Database,
  rows: BankinTransaction[]
): BankinDuplicateCandidate[] {
  const existingSourceIds = getExistingSourceTransactionIds(db);
  const certain = rows.filter(
    (row) => row.sourceTransactionId && existingSourceIds.has(row.sourceTransactionId)
  );
  const candidates: BankinDuplicateCandidate[] = [];

  if (certain.length > 0) {
    candidates.push({
      kind: 'certain',
      reason: 'Identifiant Bankin déjà importé',
      transactionIds: certain.map((row) => row.sourceTransactionId ?? row.fingerprint),
      count: certain.length,
      sample: certain.slice(0, 5),
    });
  }

  for (const group of groupRows(rows, (row) => row.transactionHash ?? row.fingerprint)) {
    if (group.length < 2) {
      continue;
    }

    candidates.push({
      kind: 'probable',
      reason: group[0].transactionHash ? 'Hash Bankin répété' : 'Empreinte normalisée répétée',
      transactionIds: group.map((row) => row.sourceTransactionId ?? row.fingerprint),
      count: group.length,
      sample: group.slice(0, 5),
    });
  }

  return candidates;
}

function detectTransferCandidates(rows: BankinTransaction[]): BankinTransferCandidate[] {
  const candidates: BankinTransferCandidate[] = [];
  const sortedRows = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const used = new Set<number>();

  for (let i = 0; i < sortedRows.length; i += 1) {
    if (used.has(i)) {
      continue;
    }

    const source = sortedRows[i];
    if (!source.isInternalTransfer && !source.isInvestmentFlow) {
      continue;
    }

    const matchIndex = sortedRows.findIndex((target, index) => {
      if (index <= i || used.has(index)) {
        return false;
      }
      return (
        target.amountCents === source.amountCents &&
        target.direction !== source.direction &&
        target.accountName !== source.accountName &&
        isWithinDays(source.date, target.date, 3)
      );
    });

    if (matchIndex === -1) {
      if (source.isInvestmentFlow) {
        candidates.push({
          groupId: `bankin-flow-${i}`,
          kind: 'investment_flow',
          confidence: 'medium',
          transactionIds: [source.sourceTransactionId ?? source.fingerprint],
          amountCents: source.amountCents,
          sample: [source],
        });
      }
      continue;
    }

    const target = sortedRows[matchIndex];
    used.add(i);
    used.add(matchIndex);
    candidates.push({
      groupId: `bankin-transfer-${i}-${matchIndex}`,
      kind:
        source.isInvestmentFlow || target.isInvestmentFlow
          ? 'investment_flow'
          : 'internal_transfer',
      confidence: 'high',
      transactionIds: [
        source.sourceTransactionId ?? source.fingerprint,
        target.sourceTransactionId ?? target.fingerprint,
      ],
      amountCents: source.amountCents,
      sample: [source, target],
    });
  }

  return candidates;
}

function upsertAccountMappings(
  db: Database.Database,
  personId: number,
  parsed: BankinParseResult,
  decisions: BankinImportDecisions
): void {
  const upsert = db.prepare(`
    INSERT INTO external_account_mappings(
      source, source_account_id, account_id, source_account_name, currency
    )
    VALUES ('bankin', ?, ?, ?, ?)
    ON CONFLICT(source, source_account_id)
    DO UPDATE SET
      account_id = excluded.account_id,
      source_account_name = excluded.source_account_name,
      currency = excluded.currency
  `);

  for (const account of parsed.accounts) {
    const decision = decisions.accounts?.[account.sourceAccountId];
    if (decision?.action === 'ignore') {
      continue;
    }

    const row = parsed.rows.find(
      (transaction) => accountDecisionKey(transaction) === account.sourceAccountId
    );
    if (!row) {
      continue;
    }

    const accountId = ensureBankinAccount(db, personId, row, decisions.accounts ?? {});
    upsert.run(account.sourceAccountId, accountId, account.accountName, account.currency);
    seedOpeningBalanceFromExport(db, accountId, account, parsed.rows);
  }
}

function seedOpeningBalanceFromExport(
  db: Database.Database,
  accountId: number,
  account: BankinParseResult['accounts'][number],
  rows: BankinTransaction[]
): void {
  if (account.balanceCents === null) return;

  const local = db
    .prepare(
      `
      SELECT accounts.opening_balance_cents AS openingBalanceCents,
        COUNT(transactions.id) AS transactionCount
      FROM accounts
      LEFT JOIN transactions ON transactions.account_id = accounts.id
      WHERE accounts.id = ?
      GROUP BY accounts.id
      `
    )
    .get(accountId) as { openingBalanceCents: number; transactionCount: number } | undefined;
  if (!local || local.openingBalanceCents !== 0 || local.transactionCount > 0) return;

  const importedMovementCents = rows
    .filter((row) => accountDecisionKey(row) === account.sourceAccountId)
    .reduce(
      (total, row) => total + (row.direction === 'inflow' ? row.amountCents : -row.amountCents),
      0
    );
  db.prepare('UPDATE accounts SET opening_balance_cents = ? WHERE id = ?').run(
    account.balanceCents - importedMovementCents,
    accountId
  );
}

function validateAccountDecisions(
  db: Database.Database,
  personId: number,
  accountDecisions: Record<string, BankinAccountDecision>
): void {
  for (const decision of Object.values(accountDecisions)) {
    if (decision.action === 'map' && decision.accountId) {
      getScopedAccountId(db, personId, decision.accountId);
    }
  }
}

function getScopedAccountId(db: Database.Database, personId: number, accountId: number): number {
  const account = db.prepare('SELECT id, person_id FROM accounts WHERE id = ?').get(accountId) as
    | { id: number; person_id: number }
    | undefined;

  if (!account) {
    throw new Error('Compte local introuvable.');
  }

  if (account.person_id !== personId) {
    throw new Error('Ce compte local appartient à un autre membre du foyer.');
  }

  return account.id;
}

function getRowStatus(
  row: BankinTransaction,
  existingSourceIds: Set<string>,
  existingFingerprints: Set<string>,
  ignoredAccountKeys: Set<string>
): 'imported' | 'duplicate' | 'ignored' {
  if (ignoredAccountKeys.has(accountDecisionKey(row))) {
    return 'ignored';
  }
  if (row.sourceTransactionId && existingSourceIds.has(row.sourceTransactionId)) {
    return 'duplicate';
  }
  if (existingFingerprints.has(row.fingerprint)) {
    return 'duplicate';
  }
  return 'imported';
}

function accountDecisionKey(row: BankinTransaction): string {
  return row.sourceAccountId ?? row.accountName;
}

function categoryDecisionKey(row: BankinTransaction): string {
  return `${row.sourceCategoryId ?? ''}\u0000${row.parentCategoryName}\u0000${row.categoryName}`;
}

function groupRows<T>(rows: T[], getKey: (row: T) => string): T[][] {
  const groups = new Map<string, T[]>();

  for (const row of rows) {
    const key = getKey(row);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }

  return [...groups.values()];
}

function isWithinDays(left: string, right: string, days: number): boolean {
  const leftDate = new Date(`${left}T00:00:00.000Z`).getTime();
  const rightDate = new Date(`${right}T00:00:00.000Z`).getTime();
  return Math.abs(rightDate - leftDate) <= days * 24 * 60 * 60 * 1000;
}
