import type Database from 'better-sqlite3';

import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';
import { parseTrCsv } from './tr-parser';

import { getFxRate } from '../../lib/domain/portfolio';
import type { TrPortfolioSnapshot } from '../../lib/legacy/trade-republic';

type TrPreviewOptions = {
  personId?: number | null;
  portfolioSnapshot?: TrPortfolioSnapshot;
};

type TrImportOptions = TrPreviewOptions & {
  customAssets?: Record<string, { symbol: string; name: string; currency: string }>;
};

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

export type TRAccountPreview = {
  accountName: string;
  currency: string;
  currentCashCents: number;
  netCashChangeCents: number;
  projectedCashCents: number;
  currentAssetsValuationCents: number;
  projectedAssetsValuationCents: number;
  projectedTotalValuationCents: number;
};

export type TRPositionPreview = {
  accountName: string;
  rawIdentifier: string;
  rawName: string;
  symbol: string;
  name: string;
  currency: string;
  currentQuantity: number;
  netQuantityChange: number;
  projectedQuantity: number;
  latestPriceCents: number;
  priceCurrency: string;
  projectedValuationCents: number;
  isMapped: boolean;
  mappedAssetId: number | null;
  mappedAssetSymbol: string | null;
  willCreateAsset: boolean;
};

export type TRTransactionPreview = {
  date: string;
  type: 'ACHAT' | 'VENTE' | 'DIVIDENDE' | 'CASH_IN' | 'CASH_OUT' | 'INTERET';
  accountName: string;
  name: string;
  rawIdentifier: string | null;
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
  feesCents: number;
  isDuplicate: boolean;
  resolvedAssetSymbol: string | null;
  willCreateAsset: boolean;
};

export type TRPreview = {
  parsed: number;
  skipped: number;
  skippedReasons: Record<string, number>;
  autoCreatedAssets: Array<{ rawIdentifier: string; name: string; currency: string }>;
  unknownAssets: Array<{ rawIdentifier: string; name: string }>;
  sample: TRPreviewRow[];
  accounts: TRAccountPreview[];
  positions: TRPositionPreview[];
  transactions: TRTransactionPreview[];
};

export type TRImportResult = TRPreview & {
  batchId: number;
  inserted: number;
  duplicates: number;
};

export function previewTrCsv(csv: string, options: TrPreviewOptions = {}): TRPreview {
  migrateDatabase();
  return previewTrCsvWithDb(getDb(), csv, options);
}

function isLikelyIsin(value: string): boolean {
  return /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(value);
}

export function previewTrCsvWithDb(
  db: Database.Database,
  csv: string,
  options: TrPreviewOptions = {}
): TRPreview {
  const parsed = parseTrCsv(csv);
  const personId = resolveImportPerson(db, options.personId);
  const existingFingerprints = getExistingFingerprints(db);

  const assets = db
    .prepare(
      `
    SELECT id, symbol, name, currency, asset_type AS assetType
    FROM assets
    ORDER BY symbol
  `
    )
    .all() as Array<{
    id: number;
    symbol: string;
    name: string;
    currency: string;
    assetType: string;
  }>;

  const aliases = getStoredAliases(db);

  const fxRates = db
    .prepare(
      `
    SELECT base_ccy AS baseCcy, quote_ccy AS quoteCcy, rate, asof
    FROM fx_rates
  `
    )
    .all() as Array<{
    baseCcy: string;
    quoteCcy: string;
    rate: number;
    asof: string;
  }>;

  const priceRows = db
    .prepare(
      `
    SELECT p.asset_id AS assetId, p.price_cents AS priceCents, p.currency
    FROM prices p
    JOIN (
      SELECT asset_id, MAX(date) as max_date
      FROM prices
      GROUP BY asset_id
    ) latest ON p.asset_id = latest.asset_id AND p.date = latest.max_date
  `
    )
    .all() as Array<{ assetId: number; priceCents: number; currency: string }>;

  const pricesMap = new Map<number, { priceCents: number; currency: string }>();
  for (const pr of priceRows) {
    pricesMap.set(pr.assetId, pr);
  }

  const dbAccounts = db
    .prepare(
      `
    SELECT id, name, currency, cash_balance_cents AS cashBalanceCents, opening_balance_cents AS openingBalanceCents
    FROM accounts
    WHERE person_id = ? AND institution = 'Trade Republic'
  `
    )
    .all(personId) as Array<{
    id: number;
    name: string;
    currency: string;
    cashBalanceCents: number | null;
    openingBalanceCents: number;
  }>;

  const csvAccountNames = new Set<string>();
  for (const row of parsed.rows) {
    csvAccountNames.add(row.accountName || 'Trade Republic CTO');
  }

  const accountsMap = new Map<
    string,
    {
      id: number | null;
      name: string;
      currency: string;
      currentCashCents: number;
    }
  >();

  for (const acc of dbAccounts) {
    accountsMap.set(acc.name, {
      id: acc.id,
      name: acc.name,
      currency: acc.currency,
      currentCashCents: acc.cashBalanceCents ?? acc.openingBalanceCents,
    });
  }

  for (const actName of csvAccountNames) {
    if (!accountsMap.has(actName)) {
      accountsMap.set(actName, {
        id: null,
        name: actName,
        currency: 'EUR',
        currentCashCents: 0,
      });
    }
  }

  for (const snapshotAccount of options.portfolioSnapshot?.accounts ?? []) {
    if (!accountsMap.has(snapshotAccount.accountName)) {
      accountsMap.set(snapshotAccount.accountName, {
        id: null,
        name: snapshotAccount.accountName,
        currency: snapshotAccount.currency,
        currentCashCents: 0,
      });
    }
  }

  const holdingsMap = new Map<string, Map<number, number>>();
  for (const acc of dbAccounts) {
    const holdings = db
      .prepare(
        `
      SELECT
        asset_id AS assetId,
        SUM(CASE WHEN transaction_type = 'ACHAT' THEN quantity ELSE -quantity END) as qty
      FROM transactions
      WHERE account_id = ? AND asset_id IS NOT NULL AND transaction_type IN ('ACHAT', 'VENTE')
      GROUP BY asset_id
    `
      )
      .all(acc.id) as Array<{ assetId: number; qty: number }>;

    const accHoldings = new Map<number, number>();
    for (const h of holdings) {
      if (h.qty > 0) {
        accHoldings.set(h.assetId, h.qty);
      }
    }
    holdingsMap.set(acc.name, accHoldings);
  }

  const netCashChangeMap = new Map<string, number>();
  const netQtyChangeMap = new Map<string, Map<string, number>>();

  const transactions: TRTransactionPreview[] = [];
  const unknownAssetsMap = new Map<string, string>();
  const autoCreatedAssetsMap = new Map<string, { name: string; currency: string }>();
  const sample: TRPreviewRow[] = [];

  for (const row of parsed.rows) {
    const isDuplicate = existingFingerprints.has(row.fingerprint);
    const accountName = row.accountName || 'Trade Republic CTO';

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

    transactions.push({
      date: row.date,
      type: row.type,
      accountName,
      name: row.name,
      rawIdentifier: row.rawIdentifier,
      quantity: row.quantity,
      unitPriceCents: row.unitPriceCents,
      amountCents: row.amountCents,
      feesCents: row.feesCents,
      isDuplicate,
      resolvedAssetSymbol: resolved ? resolved.symbol : null,
      willCreateAsset,
    });

    if (!isDuplicate) {
      let cashFlow = 0;
      if (row.type === 'CASH_IN' || row.type === 'INTERET' || row.type === 'DIVIDENDE') {
        cashFlow = row.amountCents;
      } else if (row.type === 'CASH_OUT') {
        cashFlow = -row.amountCents;
      } else if (row.type === 'ACHAT') {
        const cashAmountCents = Math.max(
          row.amountCents,
          Math.round(row.quantity * row.unitPriceCents + row.feesCents)
        );
        cashFlow = -cashAmountCents;
      } else if (row.type === 'VENTE') {
        const cashAmountCents = Math.max(
          row.amountCents,
          0,
          Math.round(row.quantity * row.unitPriceCents - row.feesCents)
        );
        cashFlow = cashAmountCents;
      }
      netCashChangeMap.set(accountName, (netCashChangeMap.get(accountName) ?? 0) + cashFlow);

      if (row.rawIdentifier && (row.type === 'ACHAT' || row.type === 'VENTE')) {
        if (!netQtyChangeMap.has(accountName)) {
          netQtyChangeMap.set(accountName, new Map());
        }
        const accQtyMap = netQtyChangeMap.get(accountName)!;
        const qtyDelta = row.type === 'ACHAT' ? row.quantity : -row.quantity;
        accQtyMap.set(row.rawIdentifier, (accQtyMap.get(row.rawIdentifier) ?? 0) + qtyDelta);
      }
    }
  }

  for (const account of options.portfolioSnapshot?.accounts ?? []) {
    for (const position of account.positions) {
      const resolved = resolveAsset(position.rawIdentifier, position.name, assets, aliases);
      if (!resolved && isLikelyIsin(position.rawIdentifier)) {
        autoCreatedAssetsMap.set(position.rawIdentifier, {
          name: position.name,
          currency: position.priceCurrency,
        });
        unknownAssetsMap.delete(position.rawIdentifier);
      }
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

  if (options.portfolioSnapshot) {
    const positions: TRPositionPreview[] = [];

    for (const account of options.portfolioSnapshot.accounts) {
      const currentHoldings = holdingsMap.get(account.accountName) ?? new Map<number, number>();
      const snapshotAssetIds = new Set<number>();

      for (const snapshotPosition of account.positions) {
        const resolved = resolveAsset(
          snapshotPosition.rawIdentifier,
          snapshotPosition.name,
          assets,
          aliases
        );
        const currentQuantity = resolved ? (currentHoldings.get(resolved.id) ?? 0) : 0;
        if (resolved) snapshotAssetIds.add(resolved.id);

        positions.push({
          accountName: account.accountName,
          rawIdentifier: snapshotPosition.rawIdentifier,
          rawName: snapshotPosition.name,
          symbol: resolved?.symbol ?? snapshotPosition.rawIdentifier,
          name: resolved?.name ?? snapshotPosition.name,
          currency: resolved?.currency ?? snapshotPosition.priceCurrency,
          currentQuantity,
          netQuantityChange: snapshotPosition.quantity - currentQuantity,
          projectedQuantity: snapshotPosition.quantity,
          latestPriceCents: snapshotPosition.latestPriceCents,
          priceCurrency: snapshotPosition.priceCurrency,
          projectedValuationCents: snapshotPosition.valuationCents,
          isMapped: resolved !== null,
          mappedAssetId: resolved?.id ?? null,
          mappedAssetSymbol: resolved?.symbol ?? null,
          willCreateAsset: !resolved && isLikelyIsin(snapshotPosition.rawIdentifier),
        });
      }

      for (const [assetId, currentQuantity] of currentHoldings) {
        if (snapshotAssetIds.has(assetId)) continue;
        const asset = assets.find((candidate) => candidate.id === assetId);
        if (!asset) continue;

        positions.push({
          accountName: account.accountName,
          rawIdentifier: asset.symbol,
          rawName: asset.name,
          symbol: asset.symbol,
          name: asset.name,
          currency: asset.currency,
          currentQuantity,
          netQuantityChange: -currentQuantity,
          projectedQuantity: 0,
          latestPriceCents: pricesMap.get(assetId)?.priceCents ?? 0,
          priceCurrency: pricesMap.get(assetId)?.currency ?? asset.currency,
          projectedValuationCents: 0,
          isMapped: true,
          mappedAssetId: assetId,
          mappedAssetSymbol: asset.symbol,
          willCreateAsset: false,
        });
      }
    }

    const accounts = options.portfolioSnapshot.accounts.map((snapshotAccount) => {
      const current = accountsMap.get(snapshotAccount.accountName);
      const accountPositions = positions.filter(
        (position) => position.accountName === snapshotAccount.accountName
      );
      const currentAssetsValuationCents = accountPositions.reduce(
        (total, position) =>
          total + Math.round(position.currentQuantity * position.latestPriceCents),
        0
      );
      const projectedAssetsValuationCents = snapshotAccount.positions.reduce(
        (total, position) => total + position.valuationCents,
        0
      );

      return {
        accountName: snapshotAccount.accountName,
        currency: snapshotAccount.currency,
        currentCashCents: current?.currentCashCents ?? 0,
        netCashChangeCents: snapshotAccount.cashCents - (current?.currentCashCents ?? 0),
        projectedCashCents: snapshotAccount.cashCents,
        currentAssetsValuationCents,
        projectedAssetsValuationCents,
        projectedTotalValuationCents: snapshotAccount.cashCents + projectedAssetsValuationCents,
      };
    });

    return {
      parsed: parsed.rows.length,
      skipped: parsed.skippedRows,
      skippedReasons: parsed.skippedReasons,
      autoCreatedAssets,
      unknownAssets,
      sample,
      accounts,
      positions,
      transactions,
    };
  }

  const positions: TRPositionPreview[] = [];
  const processedDbPositions = new Set<string>();

  const csvAssetsByAccount = new Map<string, Set<string>>();
  for (const row of parsed.rows) {
    if (row.rawIdentifier) {
      const accountName = row.accountName || 'Trade Republic CTO';
      if (!csvAssetsByAccount.has(accountName)) {
        csvAssetsByAccount.set(accountName, new Set());
      }
      csvAssetsByAccount.get(accountName)!.add(row.rawIdentifier);
    }
  }

  for (const [accountName, rawIdentifiers] of csvAssetsByAccount.entries()) {
    for (const rawIdentifier of rawIdentifiers) {
      const resolved = resolveAsset(rawIdentifier, '', assets, aliases);
      const isMapped = resolved !== null;
      const mappedAssetId = resolved ? resolved.id : null;
      const mappedAssetSymbol = resolved ? resolved.symbol : null;

      let currentQuantity = 0;
      if (mappedAssetId !== null && holdingsMap.has(accountName)) {
        currentQuantity = holdingsMap.get(accountName)!.get(mappedAssetId) ?? 0;
        processedDbPositions.add(`${accountName}|${mappedAssetId}`);
      }

      const netChangeMap = netQtyChangeMap.get(accountName);
      const netQuantityChange = netChangeMap ? (netChangeMap.get(rawIdentifier) ?? 0) : 0;
      const projectedQuantity = currentQuantity + netQuantityChange;

      let latestPriceCents = 0;
      let priceCurrency = resolved ? resolved.currency : 'EUR';
      if (mappedAssetId !== null && pricesMap.has(mappedAssetId)) {
        latestPriceCents = pricesMap.get(mappedAssetId)!.priceCents;
        priceCurrency = pricesMap.get(mappedAssetId)!.currency;
      } else {
        const matchingRows = parsed.rows.filter(
          (r) => r.rawIdentifier === rawIdentifier && r.unitPriceCents > 0
        );
        if (matchingRows.length > 0) {
          latestPriceCents = matchingRows[matchingRows.length - 1].unitPriceCents;
          priceCurrency = matchingRows[matchingRows.length - 1].currency;
        }
      }

      const rate = getFxRate(fxRates, priceCurrency, 'EUR', new Date().toISOString().slice(0, 10));
      const projectedValuationCents = Math.round(
        projectedQuantity * latestPriceCents * (rate ?? 0)
      );
      const willCreateAsset = !isMapped && isLikelyIsin(rawIdentifier);

      const symbol = rawIdentifier;
      const name =
        parsed.rows.find((r) => r.rawIdentifier === rawIdentifier)?.name || rawIdentifier;
      const currency =
        parsed.rows.find((r) => r.rawIdentifier === rawIdentifier)?.currency || 'EUR';

      positions.push({
        accountName,
        rawIdentifier,
        rawName: name,
        symbol,
        name,
        currency,
        currentQuantity,
        netQuantityChange,
        projectedQuantity,
        latestPriceCents,
        priceCurrency,
        projectedValuationCents,
        isMapped,
        mappedAssetId,
        mappedAssetSymbol,
        willCreateAsset,
      });
    }
  }

  for (const [accountName, accHoldings] of holdingsMap.entries()) {
    for (const [assetId, currentQuantity] of accHoldings.entries()) {
      if (processedDbPositions.has(`${accountName}|${assetId}`)) {
        continue;
      }

      const asset = assets.find((a) => a.id === assetId);
      if (!asset) continue;

      let latestPriceCents = 0;
      let priceCurrency = asset.currency;
      if (pricesMap.has(assetId)) {
        latestPriceCents = pricesMap.get(assetId)!.priceCents;
        priceCurrency = pricesMap.get(assetId)!.currency;
      }

      const rate = getFxRate(fxRates, priceCurrency, 'EUR', new Date().toISOString().slice(0, 10));
      const projectedValuationCents = Math.round(currentQuantity * latestPriceCents * (rate ?? 0));

      positions.push({
        accountName,
        rawIdentifier: asset.symbol,
        rawName: asset.name,
        symbol: asset.symbol,
        name: asset.name,
        currency: asset.currency,
        currentQuantity,
        netQuantityChange: 0,
        projectedQuantity: currentQuantity,
        latestPriceCents,
        priceCurrency,
        projectedValuationCents,
        isMapped: true,
        mappedAssetId: asset.id,
        mappedAssetSymbol: asset.symbol,
        willCreateAsset: false,
      });
    }
  }

  const accounts: TRAccountPreview[] = [];
  for (const [name, acc] of accountsMap.entries()) {
    const netCashChangeCents = netCashChangeMap.get(name) ?? 0;
    const projectedCashCents = acc.currentCashCents + netCashChangeCents;

    let currentAssetsValuationCents = 0;
    let projectedAssetsValuationCents = 0;

    const accPositions = positions.filter((p) => p.accountName === name);
    for (const pos of accPositions) {
      const rate = getFxRate(
        fxRates,
        pos.priceCurrency,
        'EUR',
        new Date().toISOString().slice(0, 10)
      );
      currentAssetsValuationCents += Math.round(
        pos.currentQuantity * pos.latestPriceCents * (rate ?? 0)
      );
      projectedAssetsValuationCents += pos.projectedValuationCents;
    }

    accounts.push({
      accountName: name,
      currency: acc.currency,
      currentCashCents: acc.currentCashCents,
      netCashChangeCents,
      projectedCashCents,
      currentAssetsValuationCents,
      projectedAssetsValuationCents,
      projectedTotalValuationCents: projectedCashCents + projectedAssetsValuationCents,
    });
  }

  return {
    parsed: parsed.rows.length,
    skipped: parsed.skippedRows,
    skippedReasons: parsed.skippedReasons,
    autoCreatedAssets,
    unknownAssets,
    sample,
    accounts,
    positions,
    transactions,
  };
}

export function importTrCsv(
  csv: string,
  assetMappings: Record<string, number>,
  filename: string | null = null,
  options: TrImportOptions = {}
): TRImportResult {
  migrateDatabase();
  return importTrCsvWithDb(getDb(), csv, assetMappings, filename, options);
}

export function importTrCsvWithDb(
  db: Database.Database,
  csv: string,
  assetMappings: Record<string, number>,
  filename: string | null = null,
  options: TrImportOptions = {}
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

  ensureAutoCreatedAssets(
    db,
    parsed.rows,
    assetMappings,
    options.customAssets,
    options.portfolioSnapshot
  );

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

    parsed.rows.forEach((row, index) => {
      if (isCashMovement(row.type)) {
        if (existingFingerprints.has(row.fingerprint)) {
          duplicateCount += 1;
          return;
        }

        const accountId = ensureTrAccount(db, personId, row.accountName);
        const direction = row.type === 'CASH_OUT' ? 'outflow' : 'inflow';
        const category = row.type === 'INTERET' ? 'Intérêts' : 'Flux financiers';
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
        row.type === 'DIVIDENDE' ? 'Dividendes' : 'Investissement',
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

    if (options.portfolioSnapshot) {
      reconcilePortfolioSnapshot(db, personId, batchId, options.portfolioSnapshot, assets, aliases);
    }

    refreshTradeRepublicCashBalances(db, personId);

    db.prepare('UPDATE import_batches SET row_count = ? WHERE id = ?').run(insertedCount, batchId);
  });

  insert();

  // Generate preview of what we parsed
  const preview = previewTrCsvWithDb(db, csv, {
    personId,
    portfolioSnapshot: options.portfolioSnapshot,
  });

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
  assetMappings: Record<string, number>,
  customAssets?: Record<string, { symbol: string; name: string; currency: string }>,
  portfolioSnapshot?: TrPortfolioSnapshot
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
      const hasCustom = customAssets && row.rawIdentifier && customAssets[row.rawIdentifier];
      if (
        (!row.autoCreatableAsset && !hasCustom) ||
        !row.rawIdentifier ||
        (assetMappings[row.rawIdentifier] && assetMappings[row.rawIdentifier] > 0) ||
        resolveAsset(row.rawIdentifier, row.name, assets, aliases)
      ) {
        continue;
      }

      const custom = customAssets?.[row.rawIdentifier];
      const symbol = custom?.symbol || row.rawIdentifier;
      const name = custom?.name || row.name;
      const currency = custom?.currency || row.currency;

      insertAsset.run(symbol, name, inferAssetType(name), currency);
      const asset = db.prepare('SELECT id FROM assets WHERE symbol = ?').get(symbol) as
        | { id: number }
        | undefined;

      if (asset) {
        insertAlias.run(row.rawIdentifier, asset.id);
        if (symbol !== row.rawIdentifier) {
          insertAlias.run(symbol, asset.id);
        }
        assets = getExistingAssets(db);
        aliases = getStoredAliases(db);
      }
    }

    for (const account of portfolioSnapshot?.accounts ?? []) {
      for (const position of account.positions) {
        if (resolveAsset(position.rawIdentifier, position.name, assets, aliases)) continue;

        const custom = customAssets?.[position.rawIdentifier];
        const symbol = custom?.symbol || position.rawIdentifier;
        const name = custom?.name || position.name;
        const currency = custom?.currency || position.priceCurrency;
        insertAsset.run(symbol, name, inferAssetType(name), currency);

        const asset = db.prepare('SELECT id FROM assets WHERE symbol = ?').get(symbol) as
          | { id: number }
          | undefined;
        if (asset) {
          insertAlias.run(position.rawIdentifier, asset.id);
          assets = getExistingAssets(db);
          aliases = getStoredAliases(db);
        }
      }
    }
  });

  createAssets();
}

function reconcilePortfolioSnapshot(
  db: Database.Database,
  personId: number,
  batchId: number,
  snapshot: TrPortfolioSnapshot,
  assets: Array<{ id: number; symbol: string; name: string; currency: string }>,
  aliases: Map<string, number>
): void {
  const insertAdjustment = db.prepare(`
    INSERT INTO transactions(
      account_id, person_id, booked_at, label, category, direction, amount_cents,
      transaction_type, asset_id, quantity, unit_price_cents, fees_cents, source,
      import_batch_id, is_excluded_from_cashflow
    ) VALUES (?, ?, ?, ?, 'Ajustement de synchronisation', ?, ?, ?, ?, ?, ?, 0,
      'trade_republic', ?, 1)
  `);
  const upsertPrice = db.prepare(`
    INSERT INTO prices(asset_id, date, price_cents, currency, source)
    VALUES (?, ?, ?, ?, 'trade_republic')
    ON CONFLICT(asset_id, date) DO UPDATE SET
      price_cents = excluded.price_cents,
      currency = excluded.currency,
      source = excluded.source
  `);
  const today = new Date().toISOString().slice(0, 10);

  for (const snapshotAccount of snapshot.accounts) {
    const accountId = ensureTrAccount(db, personId, snapshotAccount.accountName);
    const currentRows = db
      .prepare(
        `
        SELECT asset_id AS assetId,
          SUM(CASE WHEN transaction_type = 'ACHAT' THEN quantity ELSE -quantity END) AS quantity
        FROM transactions
        WHERE account_id = ? AND asset_id IS NOT NULL
          AND transaction_type IN ('ACHAT', 'VENTE')
        GROUP BY asset_id
        `
      )
      .all(accountId) as Array<{ assetId: number; quantity: number }>;
    const currentQuantities = new Map(currentRows.map((row) => [row.assetId, row.quantity]));
    const targetPositions = new Map<number, (typeof snapshotAccount.positions)[number]>();

    for (const position of snapshotAccount.positions) {
      const asset = resolveAsset(position.rawIdentifier, position.name, assets, aliases);
      if (!asset) {
        throw new Error(`Actif Trade Republic non résolu : ${position.rawIdentifier}`);
      }
      targetPositions.set(asset.id, position);
      upsertPrice.run(asset.id, today, position.latestPriceCents, position.priceCurrency);
    }

    const assetIds = new Set([...currentQuantities.keys(), ...targetPositions.keys()]);
    for (const assetId of assetIds) {
      const currentQuantity = currentQuantities.get(assetId) ?? 0;
      const target = targetPositions.get(assetId);
      const targetQuantity = target?.quantity ?? 0;
      const difference = targetQuantity - currentQuantity;
      if (Math.abs(difference) < 0.0000001) continue;

      const isPurchase = difference > 0;
      insertAdjustment.run(
        accountId,
        personId,
        today,
        `Ajustement quantité Trade Republic - ${target?.name ?? assetId}`,
        isPurchase ? 'outflow' : 'inflow',
        0,
        isPurchase ? 'ACHAT' : 'VENTE',
        assetId,
        Math.abs(difference),
        isPurchase ? (target?.averageBuyInCents ?? 0) : (target?.latestPriceCents ?? 0),
        batchId
      );
    }

    const derivedCash = db
      .prepare(
        `
        SELECT opening_balance_cents + COALESCE(SUM(
          CASE WHEN direction = 'inflow' THEN amount_cents ELSE -amount_cents END
        ), 0) AS balance
        FROM accounts
        LEFT JOIN transactions ON transactions.account_id = accounts.id
        WHERE accounts.id = ?
        `
      )
      .get(accountId) as { balance: number };
    const cashDifference = snapshotAccount.cashCents - derivedCash.balance;
    if (cashDifference !== 0) {
      insertAdjustment.run(
        accountId,
        personId,
        today,
        'Ajustement solde espèces Trade Republic',
        cashDifference > 0 ? 'inflow' : 'outflow',
        Math.abs(cashDifference),
        null,
        null,
        null,
        null,
        batchId
      );
    }
  }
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

function refreshTradeRepublicCashBalances(db: Database.Database, personId: number): void {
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
    WHERE person_id = ? AND institution = 'Trade Republic'
    `
  ).run(personId);
}

function resolveAsset(
  rawIdentifier: string,
  name: string,
  assets: Array<{ id: number; symbol: string; name: string; currency: string }>,
  aliases: Map<string, number>
): { id: number; symbol: string; name: string; currency: string } | null {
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
): Array<{ id: number; symbol: string; name: string; currency: string }> {
  return db
    .prepare('SELECT id, symbol, name, currency FROM assets ORDER BY symbol')
    .all() as Array<{
    id: number;
    symbol: string;
    name: string;
    currency: string;
  }>;
}

function getStoredAliases(db: Database.Database): Map<string, number> {
  const rows = db.prepare('SELECT raw_identifier, asset_id FROM asset_aliases').all() as Array<{
    raw_identifier: string;
    asset_id: number;
  }>;

  return new Map(rows.map((row) => [row.raw_identifier.toUpperCase(), row.asset_id]));
}
