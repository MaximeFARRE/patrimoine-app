import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { previewTrCsvWithDb, importTrCsvWithDb } from './tr-import-service';
import { rollbackImportBatchWithDb } from './bankin-import-service';
import type { TrPortfolioSnapshot } from '../../lib/legacy/trade-republic';

describe('Trade Republic CSV Import Service', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);

    // Seed test person and assets
    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice')").run();
    db.prepare(
      `
      INSERT INTO assets (id, symbol, name, asset_type, currency)
      VALUES
        (1, 'CW8', 'Amundi MSCI World', 'etf', 'EUR'),
        (2, 'AAPL', 'Apple Inc.', 'action', 'USD')
    `
    ).run();
  });

  const csvContent = `Date,Type,ISIN,Name,Shares,Price,Amount,Fees,Currency
2026-06-01,Achat,CW8,Amundi MSCI World,10,400.00,4000.00,1.00,EUR
2026-06-02,Achat,US0378331005,Apple Inc. (ISIN),5,150.00,750.00,1.00,USD
2026-06-03,Dividende,CW8,Amundi MSCI World,,,50.00,,EUR`;

  it('previews Trade Republic CSV and identifies unknown assets', () => {
    const preview = previewTrCsvWithDb(db, csvContent);

    expect(preview.parsed).toBe(3);
    expect(preview.skipped).toBe(0);

    // CW8 matches by symbol directly, US0378331005 is linked by asset name.
    expect(preview.unknownAssets).toEqual([]);
    expect(preview.autoCreatedAssets).toEqual([]);

    expect(preview.sample[0].resolvedAssetSymbol).toBe('CW8');
    expect(preview.sample[0].resolvedAssetId).toBe(1);
    expect(preview.sample[1].resolvedAssetSymbol).toBe('AAPL');
    expect(preview.sample[1].resolvedAssetId).toBe(2);
  });

  it('imports Trade Republic CSV with asset mappings and ignores duplicates', () => {
    // AAPL is asset ID 2. Map US0378331005 to 2.
    const mappings = { US0378331005: 2 };

    const result = importTrCsvWithDb(db, csvContent, mappings, 'tr_export.csv');

    expect(result.inserted).toBe(3);
    expect(result.duplicates).toBe(0);

    // Verify account is created
    const account = db.prepare("SELECT * FROM accounts WHERE name = 'Trade Republic CTO'").get() as
      | {
          id: number;
          account_type: string;
          institution: string;
        }
      | undefined;
    expect(account).toBeDefined();
    expect(account?.account_type).toBe('brokerage');
    expect(account?.institution).toBe('Trade Republic');

    // Verify transactions are inserted
    const txs = db
      .prepare('SELECT * FROM transactions WHERE account_id = ? ORDER BY booked_at')
      .all(account!.id) as Array<{
      transaction_type: string;
      asset_id: number;
      quantity: number;
      amount_cents: number;
    }>;
    expect(txs).toHaveLength(3);

    // Achat CW8
    expect(txs[0].transaction_type).toBe('ACHAT');
    expect(txs[0].asset_id).toBe(1);
    expect(txs[0].quantity).toBe(10);
    // cashAmount = qty * unitPrice + fees = 10 * 40000 + 100 = 400100 cents
    expect(txs[0].amount_cents).toBe(400100);

    // Achat AAPL
    expect(txs[1].transaction_type).toBe('ACHAT');
    expect(txs[1].asset_id).toBe(2); // Resolved via provided mapping
    expect(txs[1].quantity).toBe(5);

    // Try importing the same file again. It should be fully deduped
    const secondResult = importTrCsvWithDb(db, csvContent, mappings, 'tr_export.csv');
    expect(secondResult.inserted).toBe(0);
    expect(secondResult.duplicates).toBe(3);
  });

  it('splits Trade Republic transactions by exported account name', () => {
    const csv = `Date,Type,ISIN,Name,Shares,Price,Amount,Fees,Currency,Account
2026-06-01,Achat,CW8,Amundi MSCI World,10,400.00,4000.00,1.00,EUR,PEA
2026-06-02,Achat,US0378331005,Apple Inc. (ISIN),5,150.00,750.00,1.00,USD,CTO`;

    const result = importTrCsvWithDb(db, csv, { US0378331005: 2 }, 'tr_export.csv');

    expect(result.inserted).toBe(2);

    const accounts = db
      .prepare(
        `
        SELECT accounts.name, COUNT(transactions.id) AS txCount
        FROM accounts
        LEFT JOIN transactions ON transactions.account_id = accounts.id
        WHERE accounts.institution = 'Trade Republic'
        GROUP BY accounts.id
        ORDER BY accounts.name
        `
      )
      .all() as Array<{ name: string; txCount: number }>;

    expect(accounts).toEqual([
      { name: 'Trade Republic CTO', txCount: 1 },
      { name: 'Trade Republic PEA', txCount: 1 },
    ]);
  });

  it('uses the current snapshot for account values and reconciles the imported portfolio', () => {
    const csv = `Date,Type,ISIN,Name,Shares,Price,Amount,Fees,Currency,Account
2026-06-01,Achat,CW8,Amundi MSCI World,2,300.00,600.00,0.00,EUR,PEA
2026-06-02,Achat,US0378331005,Apple Inc.,1,100.00,100.00,0.00,EUR,CTO`;
    const portfolioSnapshot: TrPortfolioSnapshot = {
      accounts: [
        {
          accountName: 'Trade Republic CTO',
          currency: 'EUR',
          cashCents: 500,
          positions: [
            {
              rawIdentifier: 'US0378331005',
              name: 'Apple Inc.',
              quantity: 2,
              latestPriceCents: 20000,
              priceCurrency: 'EUR',
              valuationCents: 40000,
              averageBuyInCents: 12500,
            },
          ],
        },
        {
          accountName: 'Trade Republic PEA',
          currency: 'EUR',
          cashCents: 0,
          positions: [
            {
              rawIdentifier: 'CW8',
              name: 'Amundi MSCI World',
              quantity: 3,
              latestPriceCents: 40000,
              priceCurrency: 'EUR',
              valuationCents: 120000,
              averageBuyInCents: 32000,
            },
            {
              rawIdentifier: 'FR001400TES1',
              name: 'PEA US Tech ESG',
              quantity: 20,
              latestPriceCents: 7500,
              priceCurrency: 'EUR',
              valuationCents: 150000,
              averageBuyInCents: 7000,
            },
          ],
        },
      ],
    };

    const preview = previewTrCsvWithDb(db, csv, { portfolioSnapshot });
    expect(preview.accounts).toMatchObject([
      { accountName: 'Trade Republic CTO', projectedTotalValuationCents: 40500 },
      { accountName: 'Trade Republic PEA', projectedTotalValuationCents: 270000 },
    ]);
    expect(preview.positions.find((position) => position.name === 'Apple Inc.')).toMatchObject({
      projectedQuantity: 2,
      latestPriceCents: 20000,
      projectedValuationCents: 40000,
    });
    expect(preview.autoCreatedAssets).toContainEqual({
      rawIdentifier: 'FR001400TES1',
      name: 'PEA US Tech ESG',
      currency: 'EUR',
    });

    const imported = importTrCsvWithDb(db, csv, { US0378331005: 2 }, 'sync.csv', {
      portfolioSnapshot,
    });
    const quantities = db
      .prepare(
        `
        SELECT accounts.name, assets.name AS assetName,
          SUM(CASE WHEN transaction_type = 'ACHAT' THEN quantity ELSE -quantity END) AS quantity
        FROM transactions
        JOIN accounts ON accounts.id = transactions.account_id
        JOIN assets ON assets.id = transactions.asset_id
        GROUP BY accounts.id, assets.id
        ORDER BY accounts.name, assets.name
        `
      )
      .all();
    expect(quantities).toEqual([
      { name: 'Trade Republic CTO', assetName: 'Apple Inc.', quantity: 2 },
      { name: 'Trade Republic PEA', assetName: 'Amundi MSCI World', quantity: 3 },
      { name: 'Trade Republic PEA', assetName: 'PEA US Tech ESG', quantity: 20 },
    ]);
    expect(
      db
        .prepare(
          "SELECT name, cash_balance_cents FROM accounts WHERE institution = 'Trade Republic' ORDER BY name"
        )
        .all()
    ).toEqual([
      { name: 'Trade Republic CTO', cash_balance_cents: 500 },
      { name: 'Trade Republic PEA', cash_balance_cents: 0 },
    ]);

    rollbackImportBatchWithDb(db, imported.batchId);
    expect(db.prepare('SELECT COUNT(*) AS count FROM transactions').get()).toEqual({ count: 0 });
    expect(db.prepare('SELECT SUM(cash_balance_cents) AS balance FROM accounts').get()).toEqual({
      balance: 0,
    });
  });

  it('imports cash movements without assigning them to assets', () => {
    const csv = `Date;Type;Value;Note;ISIN;Shares;Fees;Taxes;ISIN2;Shares2;Account
2023-02-06T15:00:06;Deposit;200.00;Maxime;;;;;;CTO
2023-02-10T11:32:49;Buy;-55.97;Coinbase Global (A);US19260Q1076;1.0;-1.0;;;;CTO
2023-03-01T11:13:51;Interest;1.87;Zinsen;;;;;;CTO
2023-04-01T08:00:00;Removal;-5.99;Card Payment;;;;;;CTO`;

    const result = importTrCsvWithDb(db, csv, {}, 'pytr_export.csv');

    expect(result.inserted).toBe(4);
    expect(result.duplicates).toBe(0);

    const cashTransactions = db
      .prepare(
        `
        SELECT label, category, direction, amount_cents, asset_id, transaction_type
        FROM transactions
        WHERE asset_id IS NULL
        ORDER BY booked_at
        `
      )
      .all() as Array<{
      label: string;
      category: string;
      direction: string;
      amount_cents: number;
      asset_id: number | null;
      transaction_type: string | null;
    }>;

    expect(cashTransactions).toEqual([
      {
        label: 'Entrée espèces Trade Republic - Maxime',
        category: 'Flux financiers',
        direction: 'inflow',
        amount_cents: 20000,
        asset_id: null,
        transaction_type: null,
      },
      {
        label: 'Intérêts Trade Republic - Zinsen',
        category: 'Intérêts',
        direction: 'inflow',
        amount_cents: 187,
        asset_id: null,
        transaction_type: null,
      },
      {
        label: 'Sortie espèces Trade Republic - Card Payment',
        category: 'Flux financiers',
        direction: 'outflow',
        amount_cents: 599,
        asset_id: null,
        transaction_type: null,
      },
    ]);

    const account = db
      .prepare("SELECT cash_balance_cents FROM accounts WHERE name = 'Trade Republic CTO'")
      .get() as { cash_balance_cents: number } | undefined;
    expect(account?.cash_balance_cents).toBe(13991);
  });

  it('recalculates Trade Republic cash balances even when a reimport is fully deduplicated', () => {
    const csv = `Date,Type,ISIN,Name,Shares,Price,Amount,Fees,Currency,Account
2026-06-01,Achat,CW8,Amundi MSCI World,1,100.00,100.00,0.00,EUR,PEA`;

    const result = importTrCsvWithDb(db, csv, {}, 'tr_pea.csv');

    expect(result.inserted).toBe(1);

    const firstBalance = db
      .prepare("SELECT cash_balance_cents FROM accounts WHERE name = 'Trade Republic PEA'")
      .get() as { cash_balance_cents: number } | undefined;
    expect(firstBalance?.cash_balance_cents).toBe(-10000);

    db.prepare(
      "UPDATE accounts SET cash_balance_cents = NULL WHERE name = 'Trade Republic PEA'"
    ).run();

    const secondResult = importTrCsvWithDb(db, csv, {}, 'tr_pea.csv');

    expect(secondResult.inserted).toBe(0);
    expect(secondResult.duplicates).toBe(1);

    const recalculatedBalance = db
      .prepare("SELECT cash_balance_cents FROM accounts WHERE name = 'Trade Republic PEA'")
      .get() as { cash_balance_cents: number } | undefined;
    expect(recalculatedBalance?.cash_balance_cents).toBe(-10000);
  });

  it('auto-creates missing ISIN assets during import', () => {
    const pytrCsv = `Date;Type;Value;Note;ISIN;Shares;Fees;Taxes;ISIN2;Shares2
2023-02-10T11:32:49;Buy;-55.97;Coinbase Global (A);US19260Q1076;1.0;-1.0;;;`;

    const preview = previewTrCsvWithDb(db, pytrCsv);

    expect(preview.parsed).toBe(1);
    expect(preview.skipped).toBe(0);
    expect(preview.unknownAssets).toEqual([]);
    expect(preview.autoCreatedAssets).toEqual([
      { rawIdentifier: 'US19260Q1076', name: 'Coinbase Global (A)', currency: 'EUR' },
    ]);
    expect(preview.sample[0].willCreateAsset).toBe(true);

    const result = importTrCsvWithDb(db, pytrCsv, {}, 'pytr_export.csv');

    expect(result.inserted).toBe(1);
    expect(result.duplicates).toBe(0);

    const asset = db.prepare("SELECT * FROM assets WHERE symbol = 'US19260Q1076'").get() as
      | { id: number; name: string; asset_type: string; currency: string }
      | undefined;
    expect(asset).toMatchObject({
      name: 'Coinbase Global (A)',
      asset_type: 'action',
      currency: 'EUR',
    });

    const alias = db
      .prepare("SELECT * FROM asset_aliases WHERE raw_identifier = 'US19260Q1076'")
      .get() as { asset_id: number } | undefined;
    expect(alias?.asset_id).toBe(asset?.id);

    const tx = db.prepare('SELECT * FROM transactions WHERE source = ?').get('trade_republic') as
      | { asset_id: number; amount_cents: number; unit_price_cents: number; fees_cents: number }
      | undefined;
    expect(tx).toMatchObject({
      asset_id: asset?.id,
      amount_cents: 5597,
      unit_price_cents: 5497,
      fees_cents: 100,
    });
  });

  it('imports Trade Republic transactions for the requested person scope', () => {
    db.prepare("INSERT INTO persons (id, display_name) VALUES (2, 'Maxime')").run();
    const pytrCsv = `Date;Type;Value;Note;ISIN;Shares;Fees;Taxes;ISIN2;Shares2
2023-02-10T11:32:49;Buy;-55.97;Coinbase Global (A);US19260Q1076;1.0;-1.0;;;`;

    const result = importTrCsvWithDb(db, pytrCsv, {}, 'pytr_export.csv', { personId: 2 });

    expect(result.inserted).toBe(1);

    const account = db.prepare("SELECT * FROM accounts WHERE name = 'Trade Republic CTO'").get() as
      | { person_id: number }
      | undefined;
    expect(account?.person_id).toBe(2);

    const tx = db
      .prepare("SELECT person_id FROM transactions WHERE source = 'trade_republic'")
      .get() as { person_id: number } | undefined;
    expect(tx?.person_id).toBe(2);
  });

  it('rolls back Trade Republic import batch successfully', () => {
    const mappings = { US0378331005: 2 };
    const result = importTrCsvWithDb(db, csvContent, mappings, 'tr_export.csv');

    // Verify transactions exist
    let count = db
      .prepare('SELECT count(*) as cnt FROM transactions WHERE import_batch_id = ?')
      .get(result.batchId) as { cnt: number };
    expect(count.cnt).toBe(3);

    // Rollback batch
    const rollback = rollbackImportBatchWithDb(db, result.batchId);
    expect(rollback.deletedTransactions).toBe(3);

    // Verify transactions are deleted
    count = db
      .prepare('SELECT count(*) as cnt FROM transactions WHERE import_batch_id = ?')
      .get(result.batchId) as { cnt: number };
    expect(count.cnt).toBe(0);

    const batch = db
      .prepare('SELECT status FROM import_batches WHERE id = ?')
      .get(result.batchId) as { status: string };
    expect(batch.status).toBe('rolled_back');
  });
});
