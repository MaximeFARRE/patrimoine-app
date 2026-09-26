import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';
import {
  computePortfolioPositions,
  type Asset,
  type Price,
  type FxRate,
  type PortfolioTransaction,
  type PortfolioSummary,
  type AssetSplit,
} from '../../lib/domain/portfolio';
import {
  computePortfolioAnalytics,
  type PortfolioAnalytics,
} from '../../lib/domain/portfolio-analytics';
import type { DataScope } from '../../lib/domain/scope';
import { getAccountScopeOwnershipPctWithDb } from '../sharing/service';
import {
  buildAssetPerformanceComparison,
  type AssetPerformanceSeries,
} from './asset-performance-comparison';

export type PortfolioPageData = {
  summary: PortfolioSummary;
  incomeSummary: {
    dividendsCents: number;
    interestCents: number;
    totalCents: number;
  };
  assets: (Asset & { marketSymbol: string | null })[];
  accounts: { id: number; name: string; currency: string }[];
  transactions: (PortfolioTransaction & {
    assetSymbol: string;
    assetName: string;
    accountName: string;
  })[];
  prices: (Price & { assetSymbol: string; assetName: string })[];
  fxRates: FxRate[];
  splits: AssetSplit[];
  analytics: PortfolioAnalytics;
  assetPerformanceComparison: AssetPerformanceSeries[];
};

export function getPortfolioPageData(scope: DataScope = { type: 'family' }): PortfolioPageData {
  migrateDatabase();
  const db = getDb();

  // 1. Fetch assets
  const assetRows = db
    .prepare(
      `
    SELECT
      assets.id,
      assets.symbol,
      assets.name,
      assets.asset_type AS assetType,
      assets.currency,
      asset_market_data.market_symbol AS marketSymbol
    FROM assets
    LEFT JOIN asset_market_data ON asset_market_data.asset_id = assets.id
    ORDER BY symbol
  `
    )
    .all() as (Asset & { marketSymbol: string | null })[];

  // 2. Fetch prices
  const priceRows = db
    .prepare(
      `
    SELECT
      p.id,
      p.asset_id AS assetId,
      p.date,
      p.price_cents AS priceCents,
      p.currency,
      a.symbol AS assetSymbol,
      a.name AS assetName
    FROM prices p
    JOIN assets a ON p.asset_id = a.id
    ORDER BY p.date DESC, a.symbol
  `
    )
    .all() as (Price & { assetSymbol: string; assetName: string })[];
  const benchmarkPriceRows = db
    .prepare(
      `
    SELECT date, price_cents AS priceCents, currency
    FROM benchmark_prices
    WHERE benchmark_key = 'MSCI_WORLD'
    ORDER BY date DESC
  `
    )
    .all() as Array<Omit<Price, 'assetId'>>;

  // 3. Fetch FX rates
  const fxRows = db
    .prepare(
      `
    SELECT id, base_ccy AS baseCcy, quote_ccy AS quoteCcy, asof, rate
    FROM fx_rates
    ORDER BY asof DESC, base_ccy, quote_ccy
  `
    )
    .all() as FxRate[];

  const splitRows = db
    .prepare(
      `
    SELECT id, asset_id AS assetId, date, ratio
    FROM asset_splits
    ORDER BY date DESC, asset_id
  `
    )
    .all() as AssetSplit[];

  // 4. Fetch accounts
  const allAccountRows = db
    .prepare(
      `
    SELECT id, name, currency
    FROM accounts
    ORDER BY name
  `
    )
    .all() as { id: number; name: string; currency: string }[];
  const accountPcts = new Map(
    allAccountRows.map((account) => [
      account.id,
      getAccountScopeOwnershipPctWithDb(db, account.id, scope),
    ])
  );
  const accountRows = allAccountRows.filter((account) => (accountPcts.get(account.id) ?? 0) > 0);

  // 5. Fetch portfolio transactions
  const rawTxRows = db
    .prepare(
      `
    SELECT
      t.id,
      t.account_id AS accountId,
      t.person_id AS personId,
      t.booked_at AS bookedAt,
      t.label,
      t.category,
      t.direction,
      t.amount_cents AS amountCents,
      t.transaction_type AS transactionType,
      t.asset_id AS assetId,
      t.quantity,
      t.unit_price_cents AS unitPriceCents,
      t.fees_cents AS feesCents,
      a.symbol AS assetSymbol,
      a.name AS assetName,
      ac.name AS accountName
    FROM transactions t
    JOIN assets a ON t.asset_id = a.id
    JOIN accounts ac ON t.account_id = ac.id
    WHERE t.asset_id IS NOT NULL AND t.transaction_type IS NOT NULL
    ORDER BY t.booked_at DESC, t.id DESC
  `
    )
    .all() as (PortfolioTransaction & {
    assetSymbol: string;
    assetName: string;
    accountName: string;
  })[];
  const txRows = rawTxRows
    .filter((transaction) => (accountPcts.get(transaction.accountId) ?? 0) > 0)
    .map((transaction) => {
      const factor = (accountPcts.get(transaction.accountId) ?? 0) / 100;
      return {
        ...transaction,
        amountCents: Math.round(transaction.amountCents * factor),
        quantity: transaction.quantity === null ? null : transaction.quantity * factor,
        feesCents: Math.round(transaction.feesCents * factor),
      };
    });

  // 6. Map to domain transactions
  const domainTransactions: PortfolioTransaction[] = txRows.map((t) => ({
    id: t.id,
    accountId: t.accountId,
    personId: t.personId,
    bookedAt: t.bookedAt,
    label: t.label,
    category: t.category,
    direction: t.direction,
    amountCents: t.amountCents,
    transactionType: t.transactionType,
    assetId: t.assetId,
    quantity: t.quantity,
    unitPriceCents: t.unitPriceCents,
    feesCents: t.feesCents,
  }));

  const summary = computePortfolioPositions(
    domainTransactions,
    assetRows,
    priceRows.map((p) => ({
      assetId: p.assetId,
      date: p.date,
      priceCents: p.priceCents,
      currency: p.currency,
    })),
    fxRows,
    'EUR',
    accountRows,
    splitRows
  );

  const analyticsBenchmark: Asset | null =
    benchmarkPriceRows.length > 0
      ? {
          id: -1,
          symbol: 'MSCI_WORLD',
          name: 'MSCI World',
          assetType: 'etf',
          currency: 'EUR',
        }
      : null;
  const analytics = computePortfolioAnalytics(
    domainTransactions,
    analyticsBenchmark ? [...assetRows, analyticsBenchmark] : assetRows,
    [
      ...priceRows.map((p) => ({
        assetId: p.assetId,
        date: p.date,
        priceCents: p.priceCents,
        currency: p.currency,
      })),
      ...benchmarkPriceRows.map((price) => ({ ...price, assetId: -1 })),
    ],
    fxRows,
    'EUR',
    undefined,
    splitRows
  );

  const activeAssetIds = [
    ...new Set(
      summary.positions
        .filter((position) => position.quantity > 0)
        .map((position) => position.assetId)
    ),
  ];
  const entryPriceTotals = new Map<number, { costCents: number; quantity: number }>();
  for (const position of summary.positions.filter((item) => item.quantity > 0)) {
    const total = entryPriceTotals.get(position.assetId) ?? { costCents: 0, quantity: 0 };
    total.costCents += position.totalCostNativeCents;
    total.quantity += position.quantity;
    entryPriceTotals.set(position.assetId, total);
  }
  const entryPricesByAssetId = new Map(
    [...entryPriceTotals].map(([assetId, total]) => [assetId, total.costCents / total.quantity])
  );
  const assetPerformanceComparison = buildAssetPerformanceComparison({
    activeAssetIds,
    assets: assetRows,
    entryPricesByAssetId,
    prices: priceRows,
    splits: splitRows,
    transactions: domainTransactions,
  });

  const interestRows = db
    .prepare(
      `
    SELECT t.account_id AS accountId, COALESCE(SUM(t.amount_cents), 0) AS interestCents
    FROM transactions t
    JOIN accounts ac ON t.account_id = ac.id
    WHERE t.asset_id IS NULL
      AND t.direction = 'inflow'
      AND t.category = 'Intérêts'
    GROUP BY t.account_id
  `
    )
    .all() as Array<{ accountId: number; interestCents: number }>;
  const interestCents = interestRows.reduce(
    (sum, row) =>
      sum + Math.round((row.interestCents * (accountPcts.get(row.accountId) ?? 0)) / 100),
    0
  );

  const incomeSummary = {
    dividendsCents: summary.totalDividendsCents,
    interestCents,
    totalCents: summary.totalDividendsCents + interestCents,
  };

  return {
    summary,
    incomeSummary,
    assets: assetRows,
    accounts: accountRows,
    transactions: txRows,
    prices: priceRows,
    fxRates: fxRows,
    splits: splitRows,
    analytics,
    assetPerformanceComparison,
  };
}

export function getSecuritiesValuations(scope: DataScope): Map<number, number> {
  migrateDatabase();
  const db = getDb();

  // 1. Fetch assets
  const assets = db
    .prepare(
      `
    SELECT
      id,
      symbol,
      name,
      asset_type AS assetType,
      currency
    FROM assets
  `
    )
    .all() as Asset[];

  // 2. Fetch prices
  const prices = db
    .prepare(
      `
    SELECT
      asset_id AS assetId,
      date,
      price_cents AS priceCents,
      currency
    FROM prices
  `
    )
    .all() as Price[];

  // 3. Fetch FX rates
  const fxRates = db
    .prepare(
      `
    SELECT base_ccy AS baseCcy, quote_ccy AS quoteCcy, asof, rate
    FROM fx_rates
  `
    )
    .all() as FxRate[];

  // 4. Fetch splits
  const splits = db
    .prepare(
      `
    SELECT asset_id AS assetId, date, ratio
    FROM asset_splits
  `
    )
    .all() as AssetSplit[];

  // 5. Fetch scope accounts
  const accountRows = db
    .prepare(
      `
    SELECT id, name, currency
    FROM accounts
  `
    )
    .all() as { id: number; name: string; currency: string }[];
  const accountPcts = new Map(
    accountRows.map((account) => [
      account.id,
      getAccountScopeOwnershipPctWithDb(db, account.id, scope),
    ])
  );
  const accounts = accountRows.filter((account) => (accountPcts.get(account.id) ?? 0) > 0);

  // 6. Fetch scope transactions
  const transactionRows = db
    .prepare(
      `
      SELECT
        t.id,
        t.account_id AS accountId,
        t.person_id AS personId,
        t.booked_at AS bookedAt,
        t.label,
        t.category,
        t.direction,
        t.amount_cents AS amountCents,
        t.transaction_type AS transactionType,
        t.asset_id AS assetId,
        t.quantity,
        t.unit_price_cents AS unitPriceCents,
        t.fees_cents AS feesCents
      FROM transactions t
      WHERE t.asset_id IS NOT NULL AND t.transaction_type IS NOT NULL
    `
    )
    .all() as PortfolioTransaction[];
  const transactions = transactionRows
    .filter((transaction) => (accountPcts.get(transaction.accountId) ?? 0) > 0)
    .map((transaction) => {
      const factor = (accountPcts.get(transaction.accountId) ?? 0) / 100;
      return {
        ...transaction,
        amountCents: Math.round(transaction.amountCents * factor),
        quantity: transaction.quantity === null ? null : transaction.quantity * factor,
        feesCents: Math.round(transaction.feesCents * factor),
      };
    });

  const summary = computePortfolioPositions(
    transactions,
    assets,
    prices,
    fxRates,
    'EUR',
    accounts,
    splits
  );

  const valuations = new Map<number, number>();
  for (const pos of summary.positions) {
    if (pos.quantity > 0 && pos.totalValuationTargetCents !== null) {
      valuations.set(
        pos.accountId,
        (valuations.get(pos.accountId) ?? 0) + pos.totalValuationTargetCents
      );
    }
  }
  return valuations;
}
