import { getDb } from '../../lib/db/client';
import { getFxRatesWithDb } from '../../lib/db/fx';
import { migrateDatabase } from '../../lib/db/migrations';
import { annualizedRealizedYield, isInterestIncome } from '../../lib/domain/account-interest';
import { convertCurrencyCents, type CurrencyRate } from '../../lib/domain/currency';
import { scopePersonWhere, type DataScope } from '../../lib/domain/scope';
import { getSecuritiesValuations } from '../portfolio/queries';
import { computeWealthAggregates } from '../../lib/domain/dashboard';
import {
  computeInvestmentPerformance,
  type InvestmentPerformance,
} from '../../lib/domain/investment-performance';
import {
  getAccountOwnershipsWithDb,
  getAccountScopeOwnershipPctWithDb,
  getInterPersonBalancesWithDb,
  type AccountOwnership,
} from '../sharing/service';

type AccountRow = {
  id: number;
  name: string;
  account_type: string;
  currency: string;
  institution: string | null;
  opening_balance_cents: number;
  cash_balance_cents: number | null;
  interest_rate_annual: number | null;
  transaction_balance_cents: number | null;
  transaction_count: number;
  latest_transaction_date: string | null;
};

type TransactionRow = {
  id: number;
  booked_at: string;
  label: string;
  category: string | null;
  direction: 'inflow' | 'outflow';
  amount_cents: number;
  is_excluded_from_cashflow: number;
  account_id: number;
  account_name: string;
  account_type: string;
  currency: string;
};

export type AccountListItem = {
  id: number;
  name: string;
  type: string;
  currency: string;
  institution: string;
  balanceCents: number;
  nativeBalanceCents: number;
  transactionCount: number;
  latestTransactionDate: string | null;
  cashBalanceCents: number | null;
  nativeCashBalanceCents: number | null;
  interestRateAnnual: number | null;
  fxRate: number | null;
  fxRateDate: string | null;
  isFxMissing: boolean;
};

export type TransactionListItem = {
  id: number;
  bookedAt: string;
  label: string;
  category: string;
  direction: 'inflow' | 'outflow';
  amountCents: number;
  isExcludedFromCashflow: boolean;
  accountId: number;
  accountName: string;
  accountType: string;
  currency: string;
};

export type AccountsPageData = {
  accounts: AccountListItem[];
  recentTransactions: TransactionListItem[];
  totals: {
    totalBalanceCents: number;
    liquidBalanceCents: number;
    investedBalanceCents: number;
    debtCents: number;
  };
  currencyExposure: Array<{
    currency: string;
    nativeBalanceCents: number;
    eurValueCents: number;
    share: number;
    isFxMissing: boolean;
  }>;
  fxDownTenPercentImpactCents: number;
};

export function getAccountsPageData(scope: DataScope = { type: 'family' }): AccountsPageData {
  migrateDatabase();
  const db = getDb();
  const fxRates = getFxRatesWithDb(db);
  const valuationDate = new Date().toISOString().slice(0, 10);
  const accountWhere = '';
  const transactionFilter = scopePersonWhere(scope, 'transactions.person_id');
  const transactionWhere = transactionFilter.sql ? `WHERE ${transactionFilter.sql}` : '';

  const accountRows = db
    .prepare(
      `
      SELECT
        accounts.id,
        accounts.name,
        accounts.account_type,
        accounts.currency,
        accounts.institution,
        accounts.opening_balance_cents,
        accounts.cash_balance_cents,
        accounts.interest_rate_annual,
        COALESCE(SUM(
          CASE transactions.direction
            WHEN 'inflow' THEN transactions.amount_cents
            WHEN 'outflow' THEN -transactions.amount_cents
            ELSE 0
          END
        ), 0) AS transaction_balance_cents,
        COUNT(transactions.id) AS transaction_count,
        MAX(transactions.booked_at) AS latest_transaction_date
      FROM accounts
      LEFT JOIN transactions ON transactions.account_id = accounts.id
      ${accountWhere}
      GROUP BY accounts.id
      ORDER BY accounts.account_type, accounts.name
    `
    )
    .all() as AccountRow[];

  const recentRows = db
    .prepare(
      `
      SELECT
        transactions.id,
        transactions.booked_at,
        transactions.label,
        transactions.category,
        transactions.direction,
        transactions.amount_cents,
        transactions.is_excluded_from_cashflow,
        transactions.account_id,
        accounts.name AS account_name,
        accounts.account_type,
        accounts.currency
      FROM transactions
      JOIN accounts ON accounts.id = transactions.account_id
      ${transactionWhere}
      ORDER BY transactions.booked_at DESC, transactions.id DESC
      LIMIT 12
    `
    )
    .all(...transactionFilter.params) as TransactionRow[];

  const valuations = getSecuritiesValuations(scope);
  const accounts = accountRows
    .map((row) => ({
      row,
      pct: getAccountScopeOwnershipPctWithDb(db, row.id, scope),
    }))
    .filter((item) => item.pct > 0)
    .map((item) => toAccountListItem(item.row, valuations, item.pct, fxRates, valuationDate));

  const totals = computeTotals(accounts);
  if (scope.type === 'person') {
    totals.totalBalanceCents +=
      getInterPersonBalancesWithDb(db).find((item) => item.personId === scope.personId)
        ?.netReceivableCents ?? 0;
  }

  return {
    accounts,
    recentTransactions: recentRows.map((row) => ({
      id: row.id,
      bookedAt: row.booked_at,
      label: row.label,
      category: row.category ?? 'Non classe',
      direction: row.direction,
      amountCents: row.amount_cents,
      isExcludedFromCashflow: Boolean(row.is_excluded_from_cashflow),
      accountId: row.account_id,
      accountName: row.account_name,
      accountType: row.account_type,
      currency: row.currency,
    })),
    totals,
    ...computeCurrencyExposure(accounts),
  };
}

function computeCurrencyExposure(
  accounts: AccountListItem[]
): Pick<AccountsPageData, 'currencyExposure' | 'fxDownTenPercentImpactCents'> {
  const liquidAccounts = accounts.filter((account) =>
    ['checking', 'savings'].includes(account.type)
  );
  const byCurrency = new Map<
    string,
    { nativeBalanceCents: number; eurValueCents: number; isFxMissing: boolean }
  >();

  for (const account of liquidAccounts) {
    const current = byCurrency.get(account.currency) ?? {
      nativeBalanceCents: 0,
      eurValueCents: 0,
      isFxMissing: false,
    };
    current.nativeBalanceCents += account.nativeBalanceCents;
    current.eurValueCents += account.balanceCents;
    current.isFxMissing ||= account.isFxMissing;
    byCurrency.set(account.currency, current);
  }

  const totalKnownCents = [...byCurrency.values()].reduce(
    (total, exposure) => total + Math.max(0, exposure.eurValueCents),
    0
  );
  const currencyExposure = [...byCurrency.entries()]
    .map(([currency, exposure]) => ({
      currency,
      ...exposure,
      share: totalKnownCents > 0 ? Math.max(0, exposure.eurValueCents) / totalKnownCents : 0,
    }))
    .sort((a, b) => b.eurValueCents - a.eurValueCents);
  const foreignCurrencyValueCents = currencyExposure
    .filter((exposure) => exposure.currency !== 'EUR')
    .reduce((total, exposure) => total + Math.max(0, exposure.eurValueCents), 0);

  return {
    currencyExposure,
    fxDownTenPercentImpactCents: Math.round(foreignCurrencyValueCents * 0.1),
  };
}

function toAccountListItem(
  row: AccountRow,
  valuations: Map<number, number>,
  ownershipPct: number,
  fxRates: ReadonlyArray<CurrencyRate>,
  valuationDate: string
): AccountListItem {
  const isBrokerage = ['brokerage', 'life_insurance'].includes(row.account_type);
  const securitiesVal = valuations.get(row.id) ?? 0;
  const hasSecurities = securitiesVal > 0;

  const nativeBookCashBalance = Math.round(
    ((row.opening_balance_cents + (row.transaction_balance_cents ?? 0)) * ownershipPct) / 100
  );
  const nativeCashBalanceCents = isBrokerage
    ? row.cash_balance_cents !== null
      ? Math.round((row.cash_balance_cents * ownershipPct) / 100)
      : hasSecurities
        ? nativeBookCashBalance
        : 0
    : row.cash_balance_cents;

  const nativeBalanceCents = isBrokerage
    ? hasSecurities
      ? (nativeCashBalanceCents ?? 0)
      : nativeBookCashBalance
    : nativeBookCashBalance;
  const conversion = convertCurrencyCents(
    nativeBalanceCents,
    row.currency,
    'EUR',
    valuationDate,
    fxRates
  );
  const cashConversion =
    nativeCashBalanceCents === null
      ? null
      : convertCurrencyCents(nativeCashBalanceCents, row.currency, 'EUR', valuationDate, fxRates);
  const balanceCents = isBrokerage
    ? hasSecurities
      ? (cashConversion?.amountCents ?? 0) + securitiesVal
      : (conversion?.amountCents ?? 0)
    : (conversion?.amountCents ?? 0);

  return {
    id: row.id,
    name: row.name,
    type: row.account_type,
    currency: row.currency,
    institution: row.institution ?? 'Non renseigne',
    balanceCents,
    nativeBalanceCents,
    transactionCount: row.transaction_count,
    latestTransactionDate: row.latest_transaction_date,
    cashBalanceCents: cashConversion?.amountCents ?? null,
    nativeCashBalanceCents,
    interestRateAnnual: row.interest_rate_annual,
    fxRate: conversion?.rate ?? null,
    fxRateDate: conversion?.rateDate ?? null,
    isFxMissing: conversion === null,
  };
}

function computeTotals(accounts: AccountListItem[]): AccountsPageData['totals'] {
  const mapped = accounts.map((a) => ({
    accountType: a.type,
    balanceCents: a.balanceCents,
    cashBalanceCents: a.cashBalanceCents,
  }));
  const aggregates = computeWealthAggregates(mapped, 0);
  return {
    totalBalanceCents: aggregates.netWorthCents,
    liquidBalanceCents: aggregates.liquidAssetsCents,
    investedBalanceCents: aggregates.investedAssetsCents,
    debtCents: aggregates.debtCents,
  };
}

function daysBetween(startDate: string, endDate: string): number {
  const start = Date.parse(`${startDate.slice(0, 10)}T00:00:00.000Z`);
  const end = Date.parse(`${endDate.slice(0, 10)}T00:00:00.000Z`);

  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return 0;
  }

  return Math.floor((end - start) / 86_400_000);
}

export type AccountDetailData = {
  account: {
    id: number;
    name: string;
    type: string;
    currency: string;
    institution: string | null;
    openingBalanceCents: number;
    openingBalanceEurCents: number | null;
    balanceCents: number;
    nativeBalanceCents: number;
    transactionCount: number;
    latestTransactionDate: string | null;
    cashBalanceCents: number | null;
    nativeCashBalanceCents: number | null;
    interestRateAnnual: number | null;
    fxRate: number | null;
    fxRateDate: string | null;
    isFxMissing: boolean;
    ownerships: AccountOwnership[];
  };
  transactions: TransactionListItem[];
  monthlyBalances: { month: string; balanceCents: number }[];
  qualityIssues: {
    id: string;
    title: string;
    description: string;
    severity: 'high' | 'medium' | 'low';
  }[];
  investmentPerformance: InvestmentPerformance | null;
  interestSummary: {
    receivedNativeCents: number;
    receivedEurCents: number | null;
    observedFrom: string;
    observedTo: string;
    realizedAnnualRate: number | null;
  } | null;
  accounts: { id: number; name: string }[];
};

export function getAccountDetailPageData(
  accountId: number,
  scope: DataScope = { type: 'family' }
): AccountDetailData | null {
  migrateDatabase();
  const db = getDb();
  const fxRates = getFxRatesWithDb(db);
  const valuationDate = new Date().toISOString().slice(0, 10);

  const params = [accountId];

  const accountRow = db
    .prepare(
      `
      SELECT
        accounts.id,
        accounts.name,
        accounts.account_type,
        accounts.currency,
        accounts.institution,
        accounts.opening_balance_cents,
        accounts.cash_balance_cents,
        accounts.interest_rate_annual,
        COALESCE(SUM(
          CASE transactions.direction
            WHEN 'inflow' THEN transactions.amount_cents
            WHEN 'outflow' THEN -transactions.amount_cents
            ELSE 0
          END
        ), 0) AS transaction_balance_cents,
        COUNT(transactions.id) AS transaction_count,
        MAX(transactions.booked_at) AS latest_transaction_date
      FROM accounts
      LEFT JOIN transactions ON transactions.account_id = accounts.id
      WHERE accounts.id = ?
      GROUP BY accounts.id
    `
    )
    .get(...params) as AccountRow | undefined;

  if (!accountRow) {
    return null;
  }
  const ownershipPct = getAccountScopeOwnershipPctWithDb(db, accountId, scope);
  if (ownershipPct <= 0) return null;

  const txRows = db
    .prepare(
      `
      SELECT
        transactions.id,
        transactions.booked_at,
        transactions.label,
        transactions.category,
        transactions.direction,
        transactions.amount_cents,
        transactions.is_excluded_from_cashflow,
        transactions.account_id,
        accounts.name AS account_name,
        accounts.account_type,
        accounts.currency
      FROM transactions
      JOIN accounts ON accounts.id = transactions.account_id
      WHERE transactions.account_id = ?
      ORDER BY transactions.booked_at DESC, transactions.id DESC
    `
    )
    .all(accountId) as TransactionRow[];

  const transactions: TransactionListItem[] = txRows.map((row) => ({
    id: row.id,
    bookedAt: row.booked_at,
    label: row.label,
    category: row.category ?? 'Non classe',
    direction: row.direction,
    amountCents: row.amount_cents,
    isExcludedFromCashflow: Boolean(row.is_excluded_from_cashflow),
    accountId: row.account_id,
    accountName: row.account_name,
    accountType: row.account_type,
    currency: row.currency,
  }));

  // Find anchor month (latest transaction month or current month)
  const lastTxDate = transactions[0]?.bookedAt;
  const anchorMonth = lastTxDate ? lastTxDate.slice(0, 7) : new Date().toISOString().slice(0, 7);

  // Generate 12 months ending at anchorMonth
  const months: string[] = [];
  const [anchorYear, anchorMonthNum] = anchorMonth.split('-').map(Number);
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(anchorYear, anchorMonthNum - 1 - i, 1));
    months.push(d.toISOString().slice(0, 7));
  }

  const monthlyBalances = months.map((m) => {
    const balanceCents = transactions.reduce((acc, tx) => {
      if (tx.bookedAt.slice(0, 7) <= m) {
        return acc + (tx.direction === 'inflow' ? tx.amountCents : -tx.amountCents);
      }
      return acc;
    }, accountRow.opening_balance_cents);

    const scopedNativeCents = Math.round((balanceCents * ownershipPct) / 100);
    return {
      month: m,
      balanceCents:
        convertCurrencyCents(scopedNativeCents, accountRow.currency, 'EUR', `${m}-31`, fxRates)
          ?.amountCents ?? 0,
    };
  });

  const uncategorizedCount = transactions.filter(
    (tx) => tx.category === 'Non classe' || tx.category === null || tx.category.trim() === ''
  ).length;

  const missingInstitution = !accountRow.institution || accountRow.institution.trim() === '';

  const refDate = new Date().toISOString().slice(0, 10);
  const isStale =
    !accountRow.latest_transaction_date ||
    daysBetween(accountRow.latest_transaction_date, refDate) > 60;

  let isCreditWithoutContract = false;
  if (accountRow.account_type === 'loan') {
    const credit = db.prepare('SELECT 1 FROM credits WHERE account_id = ?').get(accountId);
    isCreditWithoutContract = !credit;
  }

  const qualityIssues: AccountDetailData['qualityIssues'] = [];

  if (uncategorizedCount > 0) {
    qualityIssues.push({
      id: 'uncategorized-transactions',
      title: 'Opérations non classées',
      description: `${uncategorizedCount} opération(s) n'ont pas de catégorie définie.`,
      severity: 'high',
    });
  }

  if (missingInstitution) {
    qualityIssues.push({
      id: 'accounts-without-institution',
      title: 'Établissement manquant',
      description: "L'établissement financier (institution) de ce compte n'est pas renseigné.",
      severity: 'low',
    });
  }

  if (isStale) {
    qualityIssues.push({
      id: 'stale-account',
      title: 'Compte inactif',
      description: "Aucune opération n'a été enregistrée sur ce compte depuis plus de 60 jours.",
      severity: 'medium',
    });
  }

  if (isCreditWithoutContract) {
    qualityIssues.push({
      id: 'credits-without-contract',
      title: 'Contrat de crédit manquant',
      description: "Ce compte de type crédit n'a pas de plan de remboursement détaillé configuré.",
      severity: 'medium',
    });
  }

  const allAccountRows = db.prepare('SELECT id, name FROM accounts ORDER BY name').all() as {
    id: number;
    name: string;
  }[];
  const allAccounts = allAccountRows.filter(
    (account) => getAccountScopeOwnershipPctWithDb(db, account.id, scope) > 0
  );

  const valuations = getSecuritiesValuations(scope);
  const securitiesVal = valuations.get(accountId) ?? 0;
  const hasSecurities = securitiesVal > 0;
  const isBrokerage = ['brokerage', 'life_insurance'].includes(accountRow.account_type);

  const bookCashBalance =
    accountRow.opening_balance_cents + (accountRow.transaction_balance_cents ?? 0);
  const cashBalanceCents = isBrokerage
    ? accountRow.cash_balance_cents !== null
      ? accountRow.cash_balance_cents
      : hasSecurities
        ? bookCashBalance
        : 0
    : accountRow.cash_balance_cents;

  const nativeBalanceCents = isBrokerage
    ? hasSecurities
      ? (cashBalanceCents ?? 0)
      : bookCashBalance
    : bookCashBalance;
  const scopedNativeBalanceCents = Math.round((nativeBalanceCents * ownershipPct) / 100);
  const conversion = convertCurrencyCents(
    scopedNativeBalanceCents,
    accountRow.currency,
    'EUR',
    valuationDate,
    fxRates
  );
  const openingConversion = convertCurrencyCents(
    Math.round((accountRow.opening_balance_cents * ownershipPct) / 100),
    accountRow.currency,
    'EUR',
    valuationDate,
    fxRates
  );
  const nativeCashBalanceCents =
    cashBalanceCents === null ? null : Math.round((cashBalanceCents * ownershipPct) / 100);
  const cashConversion =
    nativeCashBalanceCents === null
      ? null
      : convertCurrencyCents(
          nativeCashBalanceCents,
          accountRow.currency,
          'EUR',
          valuationDate,
          fxRates
        );
  const scopedBalanceCents = isBrokerage
    ? (conversion?.amountCents ?? 0) + (hasSecurities ? securitiesVal : 0)
    : (conversion?.amountCents ?? 0);
  if (conversion === null) {
    qualityIssues.push({
      id: 'missing-account-fx-rate',
      title: 'Taux de change manquant',
      description: `Ajoute une parité ${accountRow.currency}/EUR pour valoriser ce compte.`,
      severity: 'high',
    });
  }
  const interestSummary = getInterestSummary(
    transactions,
    accountRow.currency,
    scopedNativeBalanceCents,
    ownershipPct,
    valuationDate,
    fxRates
  );
  const investmentPerformance =
    accountRow.account_type === 'life_insurance'
      ? getLifeInsurancePerformance(
          db,
          accountId,
          scopedBalanceCents,
          accountRow.latest_transaction_date,
          ownershipPct
        )
      : null;

  return {
    account: {
      id: accountRow.id,
      name: accountRow.name,
      type: accountRow.account_type,
      currency: accountRow.currency,
      institution: accountRow.institution,
      openingBalanceCents: Math.round((accountRow.opening_balance_cents * ownershipPct) / 100),
      openingBalanceEurCents: openingConversion?.amountCents ?? null,
      balanceCents: scopedBalanceCents,
      nativeBalanceCents: scopedNativeBalanceCents,
      transactionCount: accountRow.transaction_count,
      latestTransactionDate: accountRow.latest_transaction_date,
      cashBalanceCents: cashConversion?.amountCents ?? null,
      nativeCashBalanceCents,
      interestRateAnnual: accountRow.interest_rate_annual,
      fxRate: conversion?.rate ?? null,
      fxRateDate: conversion?.rateDate ?? null,
      isFxMissing: conversion === null,
      ownerships: getAccountOwnershipsWithDb(db, accountId),
    },
    transactions,
    monthlyBalances,
    qualityIssues,
    investmentPerformance,
    interestSummary,
    accounts: allAccounts,
  };
}

function getInterestSummary(
  transactions: TransactionListItem[],
  currency: string,
  currentNativeBalanceCents: number,
  ownershipPct: number,
  valuationDate: string,
  fxRates: ReadonlyArray<CurrencyRate>
): AccountDetailData['interestSummary'] {
  const periodStart = new Date(`${valuationDate}T00:00:00.000Z`);
  periodStart.setUTCFullYear(periodStart.getUTCFullYear() - 1);
  const periodStartDate = periodStart.toISOString().slice(0, 10);
  const periodTransactions = transactions.filter(
    (transaction) =>
      transaction.bookedAt >= periodStartDate && transaction.bookedAt <= valuationDate
  );
  const interestTransactions = periodTransactions.filter(isInterestIncome);
  if (interestTransactions.length === 0) return null;

  let receivedNativeCents = 0;
  let receivedEurCents = 0;
  let hasMissingRate = false;
  for (const transaction of interestTransactions) {
    const scopedAmount = Math.round((transaction.amountCents * ownershipPct) / 100);
    receivedNativeCents += scopedAmount;
    const converted = convertCurrencyCents(
      scopedAmount,
      currency,
      'EUR',
      transaction.bookedAt,
      fxRates
    );
    if (converted) receivedEurCents += converted.amountCents;
    else hasMissingRate = true;
  }

  const observedFrom = periodTransactions.at(-1)?.bookedAt ?? periodStartDate;
  const observedDays = Math.max(1, daysBetween(observedFrom, valuationDate));

  return {
    receivedNativeCents,
    receivedEurCents: hasMissingRate ? null : receivedEurCents,
    observedFrom,
    observedTo: valuationDate,
    realizedAnnualRate: annualizedRealizedYield(
      receivedNativeCents,
      Math.abs(currentNativeBalanceCents),
      observedDays
    ),
  };
}

function getLifeInsurancePerformance(
  db: ReturnType<typeof getDb>,
  accountId: number,
  currentValueCents: number,
  fallbackDate: string | null,
  ownershipPct = 100
): InvestmentPerformance | null {
  const rows = db
    .prepare(
      `
      SELECT booked_at AS date, direction, amount_cents AS amountCents
      FROM transactions
      WHERE account_id = ?
        AND category IN ('Versement assurance-vie', 'Rachat assurance-vie')
      ORDER BY booked_at, id
      `
    )
    .all(accountId) as Array<{
    date: string;
    direction: 'inflow' | 'outflow';
    amountCents: number;
  }>;
  if (rows.length === 0) return null;

  const valuation = db
    .prepare(
      `
      SELECT MAX(prices.date) AS date
      FROM prices
      JOIN transactions ON transactions.asset_id = prices.asset_id
      WHERE transactions.account_id = ?
      `
    )
    .get(accountId) as { date: string | null };

  return computeInvestmentPerformance(
    currentValueCents,
    rows.map((row) => ({
      date: row.date,
      amountCents:
        Math.round((row.amountCents * ownershipPct) / 100) * (row.direction === 'inflow' ? 1 : -1),
    })),
    valuation.date ?? fallbackDate ?? new Date().toISOString().slice(0, 10)
  );
}
