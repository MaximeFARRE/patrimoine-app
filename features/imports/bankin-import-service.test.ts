import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createSharingRuleWithDb } from '../sharing/service';

import {
  importBankinCsvWithDb,
  importBankinContentWithDb,
  previewBankinCsv,
  previewBankinCsvWithDb,
  previewBankinContentWithDb,
  rollbackImportBatchWithDb,
} from './bankin-import-service';

const csv = `Date,Amount,Description,Account Name,Category Name,Parent Category Name
2026-02-02,5200.00,Salaire,Compte courant,Salaires,Entrées d'argent
2026-02-03,-68.40,Supermarche,Compte courant,Supermarché / Épicerie,Alimentation et restau.
`;

const jsonExport = JSON.stringify({
  source: 'bankin',
  metadata: { fromDate: '2026-03-01', toDate: '2026-03-16' },
  accounts: [
    {
      source: 'bankin',
      sourceAccountId: 'acc-checking',
      accountName: 'Compte courant',
      accountType: 'checking',
      balance: 1000,
      currency: 'EUR',
    },
    {
      source: 'bankin',
      sourceAccountId: 'acc-savings',
      accountName: 'Livret A',
      accountType: 'savings',
      balance: 5000,
      currency: 'EUR',
    },
  ],
  categories: [
    {
      source: 'bankin',
      sourceCategoryId: 'cat-transfer',
      name: 'Virements internes',
      parentName: 'Retraits, Chq. et Vir.',
    },
    {
      source: 'bankin',
      sourceCategoryId: 'cat-bank-fees',
      name: 'Frais bancaires',
      parentName: 'Banque',
    },
  ],
  transactions: [
    {
      source: 'bankin',
      sourceTransactionId: 'tx-out',
      sourceAccountId: 'acc-checking',
      sourceCategoryId: 'cat-transfer',
      transactionHash: 'hash-out',
      date: '2026-03-15',
      amount: -500,
      currency: 'EUR',
      labelClean: 'virement vers livret',
    },
    {
      source: 'bankin',
      sourceTransactionId: 'tx-in',
      sourceAccountId: 'acc-savings',
      sourceCategoryId: 'cat-transfer',
      transactionHash: 'hash-in',
      date: '2026-03-16',
      amount: 500,
      currency: 'EUR',
      labelClean: 'virement de compte courant',
    },
    {
      source: 'bankin',
      sourceTransactionId: 'tx-fee',
      sourceAccountId: 'acc-checking',
      sourceCategoryId: 'cat-bank-fees',
      transactionHash: 'hash-fee',
      date: '2026-03-16',
      amount: -2.5,
      currency: 'EUR',
      labelClean: 'frais bancaires',
    },
  ],
});

describe('bankin import service', () => {
  it('previews parsed rows', () => {
    const preview = previewBankinCsv(csv);

    expect(preview.parsed).toBe(2);
    expect(preview.skipped).toBe(0);
    expect(preview.accounts).toEqual(['Compte courant']);
    expect(preview.sample).toHaveLength(2);
  });

  it('imports transactions and skips duplicates', () => {
    const db = createTestDb();
    const firstImport = importBankinCsvWithDb(db, csv, 'bankin.csv');
    const secondImport = importBankinCsvWithDb(db, csv, 'bankin.csv');

    expect(firstImport.inserted).toBe(2);
    expect(firstImport.duplicates).toBe(0);
    expect(secondImport.inserted).toBe(0);
    expect(secondImport.duplicates).toBe(2);

    const transactions = db
      .prepare('SELECT label, direction, amount_cents FROM transactions ORDER BY booked_at')
      .all();
    const batches = db.prepare('SELECT source, row_count FROM import_batches ORDER BY id').all();

    expect(transactions).toEqual([
      { label: 'Salaire', direction: 'inflow', amount_cents: 520000 },
      { label: 'Supermarche', direction: 'outflow', amount_cents: 6840 },
    ]);
    expect(batches).toEqual([
      { source: 'bankin', row_count: 2 },
      { source: 'bankin', row_count: 0 },
    ]);
  });

  it('previews JSON accounts, categories, duplicates and transfer candidates', () => {
    const db = createTestDb();
    const preview = previewBankinContentWithDb(db, jsonExport);

    expect(preview.summary).toMatchObject({
      format: 'json',
      accountCount: 2,
      categoryCount: 2,
      transactionCount: 3,
      transferCandidateCount: 1,
    });
    expect(preview.accountCandidates).toHaveLength(2);
    expect(preview.categoryCandidates).toMatchObject([
      { targetCategory: 'Flux financiers', isExcludedFromCashflow: true },
      { targetCategory: 'Frais bancaires', isExcludedFromCashflow: false },
    ]);
  });

  it('limits account mapping choices to the requested person during preview', () => {
    const db = createTestDb();

    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice'), (2, 'Bob')").run();
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, institution)
      VALUES
        (11, 1, 'Compte courant', 'checking', 'EUR', 'Banque Alice'),
        (22, 2, 'Compte courant', 'checking', 'EUR', 'Banque Bob')
      `
    ).run();
    db.prepare(
      `
      INSERT INTO external_account_mappings(source, source_account_id, account_id, source_account_name, currency)
      VALUES ('bankin', 'acc-checking', 11, 'Compte courant', 'EUR')
      `
    ).run();

    const familyPreview = previewBankinContentWithDb(db, jsonExport);
    const bobPreview = previewBankinContentWithDb(db, jsonExport, { personId: 2 });

    expect(familyPreview.existingAccounts.map((account) => account.id)).toEqual([11, 22]);
    expect(bobPreview.existingAccounts).toEqual([
      expect.objectContaining({
        id: 22,
        personId: 2,
        personName: 'Bob',
      }),
    ]);
    expect(bobPreview.accountCandidates[0]).toMatchObject({
      mappedAccountId: null,
      defaultAction: 'create',
    });
  });

  it('imports JSON idempotently using source ids and saves account mappings', () => {
    const db = createTestDb();
    const preview = previewBankinContentWithDb(db, jsonExport);
    const imported = importBankinContentWithDb(db, jsonExport, 'bankin.json', {
      accounts: Object.fromEntries(
        preview.accountCandidates.map((account) => [
          account.key,
          {
            action: 'create',
            accountName: account.accountName,
            accountType: account.accountType ?? 'checking',
            institution: 'Banque Test',
            currency: account.currency,
          },
        ])
      ),
      categories: Object.fromEntries(
        preview.categoryCandidates.map((category) => [category.key, category.targetCategory])
      ),
      acceptTransferGroups: preview.transferCandidates.map((transfer) => transfer.groupId),
    });
    const reimported = importBankinContentWithDb(db, jsonExport, 'bankin.json');

    expect(imported.inserted).toBe(3);
    expect(reimported.inserted).toBe(0);
    expect(reimported.duplicates).toBe(3);
    expect(
      db
        .prepare("SELECT COUNT(*) AS count FROM external_account_mappings WHERE source = 'bankin'")
        .get()
    ).toEqual({ count: 2 });
    expect(
      db
        .prepare(
          `SELECT accounts.name,
             accounts.opening_balance_cents + SUM(
               CASE transactions.direction WHEN 'inflow' THEN transactions.amount_cents
                 ELSE -transactions.amount_cents END
             ) AS balanceCents
           FROM accounts
           JOIN transactions ON transactions.account_id = accounts.id
           GROUP BY accounts.id
           ORDER BY accounts.name`
        )
        .all()
    ).toEqual([
      { name: 'Compte courant', balanceCents: 100000 },
      { name: 'Livret A', balanceCents: 500000 },
    ]);
  });

  it('keeps manually edited and deleted transactions authoritative on reimport', () => {
    const db = createTestDb();
    importBankinContentWithDb(db, jsonExport, 'bankin.json');

    const edited = db
      .prepare(
        `
        SELECT transactions.id
        FROM transactions
        JOIN import_rows ON import_rows.transaction_id = transactions.id
        WHERE import_rows.source_row_id = 'tx-fee'
        `
      )
      .get() as { id: number };
    const deleted = db
      .prepare(
        `
        SELECT transactions.id
        FROM transactions
        JOIN import_rows ON import_rows.transaction_id = transactions.id
        WHERE import_rows.source_row_id = 'tx-out'
        `
      )
      .get() as { id: number };

    db.prepare(
      `
      UPDATE transactions
      SET label = 'Libellé corrigé', category = 'Catégorie manuelle', amount_cents = 999
      WHERE id = ?
      `
    ).run(edited.id);
    db.prepare('DELETE FROM transactions WHERE id = ?').run(deleted.id);

    const reimported = importBankinContentWithDb(db, jsonExport, 'bankin.json');
    const remaining = db
      .prepare('SELECT label, category, amount_cents FROM transactions ORDER BY id')
      .all();

    expect(reimported).toMatchObject({ inserted: 0, duplicates: 3 });
    expect(remaining).toEqual([
      expect.objectContaining({ label: 'virement de compte courant' }),
      {
        label: 'Libellé corrigé',
        category: 'Catégorie manuelle',
        amount_cents: 999,
      },
    ]);
    expect(
      db
        .prepare(
          `
          SELECT COUNT(*) AS count
          FROM import_rows
          WHERE source_row_id = 'tx-out' AND transaction_id IS NOT NULL
          `
        )
        .get()
    ).toEqual({ count: 0 });
  });

  it('marks accepted transfers as excluded from cashflow', () => {
    const db = createTestDb();
    const preview = previewBankinContentWithDb(db, jsonExport);
    importBankinContentWithDb(db, jsonExport, 'bankin.json', {
      acceptTransferGroups: preview.transferCandidates.map((transfer) => transfer.groupId),
    });

    const transferRows = db
      .prepare(
        `
        SELECT category, is_internal_transfer, is_excluded_from_cashflow, transfer_group_id
        FROM transactions
        WHERE category = 'Flux financiers'
        ORDER BY booked_at
        `
      )
      .all();

    expect(transferRows).toHaveLength(2);
    expect(transferRows).toEqual([
      expect.objectContaining({
        is_internal_transfer: 1,
        is_excluded_from_cashflow: 1,
      }),
      expect.objectContaining({
        is_internal_transfer: 1,
        is_excluded_from_cashflow: 1,
      }),
    ]);
  });

  it('excludes both legs when only one side is categorized as an internal transfer', () => {
    const db = createTestDb();
    const content = JSON.stringify({
      source: 'bankin',
      exportVersion: '2.0',
      accounts: [
        {
          sourceAccountId: 'checking',
          accountName: 'Compte courant',
          accountKind: 'checking',
          currency: 'EUR',
        },
        {
          sourceAccountId: 'savings',
          accountName: 'Livret',
          accountKind: 'savings',
          currency: 'EUR',
        },
      ],
      categories: [
        {
          sourceCategoryId: 'internal',
          name: 'Virements internes',
          parentName: 'Retraits, Chq. et Vir.',
        },
        {
          sourceCategoryId: 'other-income',
          name: 'Autres rentrées',
          parentName: "Entrées d'argent",
        },
      ],
      transactions: [
        {
          sourceTransactionId: 'transfer-out',
          sourceAccountId: 'checking',
          sourceCategoryId: 'internal',
          date: '2026-01-10',
          amount: -500,
          currency: 'EUR',
          labelClean: 'virement livret',
          transactionHash: 'out-hash',
        },
        {
          sourceTransactionId: 'transfer-in',
          sourceAccountId: 'savings',
          sourceCategoryId: 'other-income',
          date: '2026-01-11',
          amount: 500,
          currency: 'EUR',
          labelClean: 'reception virement',
          transactionHash: 'in-hash',
        },
      ],
    });
    const preview = previewBankinContentWithDb(db, content);

    expect(preview.transferCandidates).toHaveLength(1);
    importBankinContentWithDb(db, content, 'bankin.json', {
      acceptTransferGroups: [preview.transferCandidates[0].groupId],
    });

    expect(
      db
        .prepare(
          `
          SELECT label, is_internal_transfer, is_excluded_from_cashflow
          FROM transactions ORDER BY booked_at
          `
        )
        .all()
    ).toEqual([
      {
        label: 'virement livret',
        is_internal_transfer: 1,
        is_excluded_from_cashflow: 1,
      },
      {
        label: 'reception virement',
        is_internal_transfer: 1,
        is_excluded_from_cashflow: 1,
      },
    ]);
  });

  it('keeps probable hash duplicates visible without dropping them automatically', () => {
    const db = createTestDb();
    const duplicateHashExport = JSON.stringify({
      source: 'bankin',
      accounts: [
        {
          sourceAccountId: 'acc-1',
          accountName: 'Pocket EUR',
          accountType: 'checking',
          currency: 'EUR',
        },
      ],
      categories: [
        {
          sourceCategoryId: 'cat-gift',
          name: 'Cadeaux',
          parentName: 'Achats & Shopping',
        },
      ],
      transactions: [
        {
          sourceTransactionId: 'tx-a',
          transactionHash: 'same-hash',
          sourceAccountId: 'acc-1',
          sourceCategoryId: 'cat-gift',
          date: '2026-03-02',
          amount: -5,
          currency: 'EUR',
          labelClean: 'taratata',
        },
        {
          sourceTransactionId: 'tx-b',
          transactionHash: 'same-hash',
          sourceAccountId: 'acc-1',
          sourceCategoryId: 'cat-gift',
          date: '2026-03-02',
          amount: -5,
          currency: 'EUR',
          labelClean: 'taratata',
        },
      ],
    });

    const preview = previewBankinContentWithDb(db, duplicateHashExport);
    const imported = importBankinContentWithDb(db, duplicateHashExport, 'bankin.json');

    expect(preview.summary.probableDuplicateCount).toBe(2);
    expect(imported.inserted).toBe(2);
  });

  it('uses stored category mappings during preview and import', () => {
    const db = createTestDb();
    db.prepare(
      `
      INSERT INTO category_mappings(source, source_category, source_parent_category, target_category)
      VALUES ('bankin', 'Supermarché / Épicerie', 'Alimentation et restau.', 'Alimentation familiale')
      `
    ).run();

    const preview = previewBankinCsvWithDb(db, csv);
    const imported = importBankinCsvWithDb(db, csv, 'bankin.csv');
    const rows = db.prepare('SELECT label, category FROM transactions ORDER BY booked_at').all();

    expect(preview.categories).toEqual(['Alimentation familiale', 'Salaire']);
    expect(imported.categories).toEqual(['Alimentation familiale', 'Salaire']);
    expect(rows).toEqual([
      { label: 'Salaire', category: 'Salaire' },
      { label: 'Supermarche', category: 'Alimentation familiale' },
    ]);
  });

  it('rolls back one import batch without touching other transactions', () => {
    const db = createTestDb();
    const imported = importBankinCsvWithDb(db, csv, 'bankin.csv');

    db.prepare(
      `
      INSERT INTO transactions(account_id, person_id, booked_at, label, category, direction, amount_cents, source)
      SELECT id, person_id, '2026-02-04', 'Manuel', 'Loisirs', 'outflow', 1200, 'manual'
      FROM accounts
      LIMIT 1
      `
    ).run();

    const rollback = rollbackImportBatchWithDb(db, imported.batchId);

    expect(rollback).toEqual({ batchId: imported.batchId, deletedTransactions: 2 });
    expect(db.prepare('SELECT COUNT(*) AS count FROM transactions').get()).toEqual({ count: 1 });
    expect(
      db.prepare('SELECT status FROM import_batches WHERE id = ?').get(imported.batchId)
    ).toEqual({
      status: 'rolled_back',
    });
    expect(
      db.prepare('SELECT COUNT(*) AS count FROM import_rows WHERE transaction_id IS NOT NULL').get()
    ).toEqual({ count: 0 });
  });

  it('allows reimporting the same rows after rollback', () => {
    const db = createTestDb();
    const imported = importBankinCsvWithDb(db, csv, 'bankin.csv');

    rollbackImportBatchWithDb(db, imported.batchId);
    const reimported = importBankinCsvWithDb(db, csv, 'bankin.csv');

    expect(reimported.inserted).toBe(2);
    expect(reimported.duplicates).toBe(0);
    expect(db.prepare('SELECT COUNT(*) AS count FROM transactions').get()).toEqual({ count: 2 });
  });

  it('fails clearly when rolling back an unknown batch', () => {
    const db = createTestDb();

    expect(() => rollbackImportBatchWithDb(db, 999)).toThrow('Import introuvable.');
  });

  it('imports transactions and associates accounts to the specified personId', () => {
    const db = createTestDb();

    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice'), (2, 'Bob')").run();

    const imported = importBankinCsvWithDb(db, csv, 'bankin.csv', {}, { personId: 2 });

    expect(imported.inserted).toBe(2);

    const transactions = db.prepare('SELECT person_id, label, direction FROM transactions').all();
    expect(transactions).toEqual([
      { person_id: 2, label: 'Salaire', direction: 'inflow' },
      { person_id: 2, label: 'Supermarche', direction: 'outflow' },
    ]);

    const accounts = db.prepare('SELECT person_id, name FROM accounts').all();
    expect(accounts).toEqual([{ person_id: 2, name: 'Compte courant' }]);
  });

  it('rejects account mappings to another person during scoped import', () => {
    const db = createTestDb();

    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice'), (2, 'Bob')").run();
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, institution)
      VALUES (11, 1, 'Compte courant', 'checking', 'EUR', 'Banque Alice')
      `
    ).run();

    expect(() =>
      importBankinCsvWithDb(
        db,
        csv,
        'bankin.csv',
        {
          accounts: {
            'Compte courant': {
              action: 'map',
              accountId: 11,
            },
          },
        },
        { personId: 2 }
      )
    ).toThrow('Ce compte local appartient à un autre membre du foyer.');

    expect(db.prepare('SELECT COUNT(*) AS count FROM transactions').get()).toEqual({ count: 0 });
    expect(db.prepare('SELECT COUNT(*) AS count FROM import_batches').get()).toEqual({ count: 0 });
  });

  it('applies an existing sharing rule to newly imported transactions', () => {
    const db = createTestDb();
    db.prepare("INSERT INTO persons(id, display_name) VALUES (1, 'Maxime'), (2, 'Père')").run();
    importBankinCsvWithDb(db, csv, 'initial.csv');
    const transaction = db
      .prepare("SELECT id FROM transactions WHERE label = 'Supermarche'")
      .get() as { id: number };
    createSharingRuleWithDb(db, {
      transactionId: transaction.id,
      name: 'Dépense récurrente',
      payerPersonId: 1,
      counterpartyPersonId: 2,
      counterpartyPct: 50,
    });

    importBankinCsvWithDb(
      db,
      'Date,Amount,Description,Account Name,Category Name,Parent Category Name\n2026-03-03,-70.00,Supermarche,Compte courant,Supermarché / Épicerie,Alimentation et restau.\n',
      'next.csv'
    );

    const sharing = db
      .prepare(
        `SELECT shared_transactions.allocation_source
         FROM shared_transactions JOIN transactions ON transactions.id = shared_transactions.transaction_id
         WHERE transactions.booked_at = '2026-03-03'`
      )
      .get();
    expect(sharing).toEqual({ allocation_source: 'rule' });
  });
});

function createTestDb(): Database.Database {
  const db = new Database(':memory:');
  const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
  db.exec(schema);
  return db;
}
