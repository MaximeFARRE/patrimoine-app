import { getDb } from '@/lib/db/client';
import { migrateDatabase } from '@/lib/db/migrations';
import {
  computeDataQualitySummary,
  type DataQualityAccount,
  type DataQualityAsset,
  type DataQualityCredit,
  type DataQualityFxRate,
  type DataQualityImportBatch,
  type DataQualitySummary,
  type DataQualityTransaction,
} from '@/lib/domain/data-quality';
import { scopePersonWhere, type DataScope } from '@/lib/domain/scope';

type TransactionRow = {
  id: number;
  booked_at: string;
  category: string | null;
};

type AccountRow = {
  id: number;
  name: string;
  account_type: string;
  institution: string | null;
  transaction_count: number;
  latest_transaction_date: string | null;
};

type AssetRow = {
  id: number;
  symbol: string;
  name: string;
  currency: string;
  active_quantity: number | null;
  latest_price_date: string | null;
};

type FxRateRow = {
  base_ccy: string;
  quote_ccy: string;
  asof: string;
};

type ImportBatchRow = {
  id: number;
  imported_at: string;
  status: string;
};

type CreditRow = {
  account_id: number;
};

export type DataQualityPageData = {
  referenceDate: string;
  scopeLabel: string;
  summary: DataQualitySummary;
};

export function getDataQualityData(scope: DataScope = { type: 'family' }): DataQualityPageData {
  migrateDatabase();
  const db = getDb();
  const referenceDate = new Date().toISOString().slice(0, 10);
  const personFilter = scopePersonWhere(scope, 'person_id');
  const personWhere = personFilter.sql ? `WHERE ${personFilter.sql}` : '';
  const transactionAssetWhere = personFilter.sql
    ? `WHERE asset_id IS NOT NULL AND ${personFilter.sql}`
    : 'WHERE asset_id IS NOT NULL';

  const transactionRows = db
    .prepare(
      `
      SELECT id, booked_at, category
      FROM transactions
      ${personWhere}
      ORDER BY booked_at ASC
    `
    )
    .all(...personFilter.params) as TransactionRow[];

  const accountRows = db
    .prepare(
      `
      SELECT
        accounts.id,
        accounts.name,
        accounts.account_type,
        accounts.institution,
        COUNT(transactions.id) AS transaction_count,
        MAX(transactions.booked_at) AS latest_transaction_date
      FROM accounts
      LEFT JOIN transactions ON transactions.account_id = accounts.id
      ${personWhere ? `WHERE accounts.${personFilter.sql}` : ''}
      GROUP BY accounts.id
      ORDER BY accounts.name
    `
    )
    .all(...personFilter.params) as AccountRow[];

  const assetRows = db
    .prepare(
      `
      SELECT
        assets.id,
        assets.symbol,
        assets.name,
        assets.currency,
        COALESCE(positions.active_quantity, 0) AS active_quantity,
        latest_prices.latest_price_date
      FROM assets
      LEFT JOIN (
        SELECT
          asset_id,
          SUM(
            CASE transaction_type
              WHEN 'ACHAT' THEN COALESCE(quantity, 0)
              WHEN 'VENTE' THEN -COALESCE(quantity, 0)
              ELSE 0
            END
          ) AS active_quantity
        FROM transactions
        ${transactionAssetWhere}
        GROUP BY asset_id
      ) positions ON positions.asset_id = assets.id
      LEFT JOIN (
        SELECT asset_id, MAX(date) AS latest_price_date
        FROM prices
        GROUP BY asset_id
      ) latest_prices ON latest_prices.asset_id = assets.id
      ORDER BY assets.symbol
    `
    )
    .all(...personFilter.params) as AssetRow[];

  const fxRows = db
    .prepare(
      `
      SELECT base_ccy, quote_ccy, asof
      FROM fx_rates
      ORDER BY asof DESC
    `
    )
    .all() as FxRateRow[];

  const importRows = db
    .prepare(
      `
      SELECT id, imported_at, status
      FROM import_batches
      ORDER BY imported_at DESC
    `
    )
    .all() as ImportBatchRow[];

  const creditRows = db
    .prepare(
      `
      SELECT account_id
      FROM credits
      ${personWhere}
      ORDER BY account_id
    `
    )
    .all(...personFilter.params) as CreditRow[];

  return {
    referenceDate,
    scopeLabel: getScopeLabel(scope),
    summary: computeDataQualitySummary({
      referenceDate,
      transactions: transactionRows.map(toDataQualityTransaction),
      accounts: accountRows.map(toDataQualityAccount),
      assets: assetRows.map(toDataQualityAsset),
      fxRates: fxRows.map(toDataQualityFxRate),
      importBatches: importRows.map(toDataQualityImportBatch),
      credits: creditRows.map(toDataQualityCredit),
    }),
  };
}

function getScopeLabel(scope: DataScope): string {
  if (scope.type === 'family') {
    return 'Famille complète';
  }

  const person = getDb()
    .prepare('SELECT display_name FROM persons WHERE id = ?')
    .get(scope.personId) as { display_name: string } | undefined;

  return person?.display_name ?? 'Personne';
}

function toDataQualityTransaction(row: TransactionRow): DataQualityTransaction {
  return {
    id: row.id,
    bookedAt: row.booked_at,
    category: row.category,
  };
}

function toDataQualityAccount(row: AccountRow): DataQualityAccount {
  return {
    id: row.id,
    name: row.name,
    accountType: row.account_type,
    institution: row.institution,
    transactionCount: row.transaction_count,
    latestTransactionDate: row.latest_transaction_date,
  };
}

function toDataQualityAsset(row: AssetRow): DataQualityAsset {
  return {
    id: row.id,
    symbol: row.symbol,
    name: row.name,
    currency: row.currency,
    activeQuantity: row.active_quantity ?? 0,
    latestPriceDate: row.latest_price_date,
  };
}

function toDataQualityFxRate(row: FxRateRow): DataQualityFxRate {
  return {
    baseCcy: row.base_ccy,
    quoteCcy: row.quote_ccy,
    asof: row.asof,
  };
}

function toDataQualityImportBatch(row: ImportBatchRow): DataQualityImportBatch {
  return {
    id: row.id,
    importedAt: row.imported_at,
    status: row.status,
  };
}

function toDataQualityCredit(row: CreditRow): DataQualityCredit {
  return {
    accountId: row.account_id,
  };
}
