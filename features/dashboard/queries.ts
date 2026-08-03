import { getDb } from '../../lib/db/client';
import { getFxRatesWithDb } from '../../lib/db/fx';
import { migrateDatabase } from '../../lib/db/migrations';
import { convertCurrencyCents, type CurrencyRate } from '../../lib/domain/currency';
import {
  computeDashboardSummary,
  type DashboardAccount,
  type DashboardSummary,
  type DashboardTransaction,
} from '../../lib/domain/dashboard';
import {
  computeInvestmentCapacity,
  type InvestmentCapacitySummary,
} from '../../lib/domain/investment-capacity';
import type { DataScope } from '../../lib/domain/scope';
import { getMilestoneProgress, type MilestoneProgress } from '../../lib/domain/milestones';
import { getPrivateAssetsSumCents } from '../private-assets/queries';
import { getSecuritiesValuations } from '../portfolio/queries';
import {
  calculateCounterpartyShareCents,
  getAccountScopeOwnershipPctWithDb,
  getInterPersonBalancesWithDb,
} from '../sharing/service';
import { getWealthHistory, recordWealthSnapshot, type WealthHistory } from './snapshot-service';

type AccountRow = {
  id: number;
  account_type: string;
  opening_balance_cents: number;
  cash_balance_cents: number | null;
  balance_cents: number;
  currency: string;
};

type TransactionRow = {
  id: number;
  account_id: number;
  booked_at: string;
  direction: 'inflow' | 'outflow';
  amount_cents: number;
  category: string | null;
  is_excluded_from_cashflow: number;
  label: string;
  person_id: number;
  payer_person_id: number | null;
  counterparty_person_id: number | null;
  counterparty_pct: number | null;
  currency: string;
};

type PersonRow = {
  id: number;
  display_name: string;
};

export type DashboardData = {
  personName: string;
  month: string;
  summary: DashboardSummary;
  recentTransactions: Array<{
    id: number;
    label: string;
    category: string;
    bookedAt: string;
    direction: 'inflow' | 'outflow';
    amountCents: number;
  }>;
  milestoneProgress: MilestoneProgress;
  investmentCapacity: InvestmentCapacitySummary;
  wealthHistory: WealthHistory;
  interPersonBalanceCents: number;
};

export function getDashboardData(scope: DataScope, scopeLabel: string): DashboardData {
  migrateDatabase();
  const db = getDb();
  const fxRates = getFxRatesWithDb(db);
  const valuationDate = new Date().toISOString().slice(0, 10);
  const person = db.prepare('SELECT id, display_name FROM persons ORDER BY id LIMIT 1').get() as
    | PersonRow
    | undefined;

  if (!person && scope.type === 'person') {
    return emptyDashboardData();
  }

  const accountRows = db
    .prepare(
      `
      SELECT accounts.id, accounts.account_type, accounts.opening_balance_cents,
        accounts.cash_balance_cents, accounts.currency,
        accounts.opening_balance_cents + COALESCE(SUM(
          CASE transactions.direction WHEN 'inflow' THEN transactions.amount_cents
            ELSE -transactions.amount_cents END
        ), 0) AS balance_cents
      FROM accounts
      LEFT JOIN transactions ON transactions.account_id = accounts.id
      GROUP BY accounts.id
      ORDER BY accounts.id
    `
    )
    .all() as AccountRow[];

  const transactionRows = db
    .prepare(
      `
      SELECT transactions.id, transactions.account_id, transactions.booked_at, transactions.label,
        transactions.direction, transactions.amount_cents, transactions.category,
        transactions.is_excluded_from_cashflow, transactions.person_id,
        accounts.currency,
        shared_transactions.payer_person_id, shared_transactions.counterparty_person_id,
        shared_transactions.counterparty_pct
      FROM transactions
      JOIN accounts ON accounts.id = transactions.account_id
      LEFT JOIN shared_transactions ON shared_transactions.transaction_id = transactions.id
      ORDER BY transactions.booked_at, transactions.id
    `
    )
    .all() as TransactionRow[];

  const valuations = getSecuritiesValuations(scope);

  const accounts: DashboardAccount[] = accountRows.flatMap((row) => {
    const pct = getAccountScopeOwnershipPctWithDb(db, row.id, scope);
    if (pct <= 0) return [];
    const currentBalance = convertCurrencyCents(
      Math.round((row.balance_cents * pct) / 100),
      row.currency,
      'EUR',
      valuationDate,
      fxRates
    );
    const cashBalance =
      row.cash_balance_cents === null
        ? null
        : convertCurrencyCents(
            Math.round((row.cash_balance_cents * pct) / 100),
            row.currency,
            'EUR',
            valuationDate,
            fxRates
          );
    return [
      {
        id: row.id,
        accountType: row.account_type,
        openingBalanceCents: 0,
        currentBalanceCents: currentBalance?.amountCents ?? 0,
        cashBalanceCents: cashBalance?.amountCents ?? null,
        securitiesValuationCents: valuations.get(row.id) ?? 0,
      },
    ];
  });

  const scopedRows = transactionRows
    .map((row) => allocateTransaction(row, scope))
    .filter((row): row is TransactionRow => row !== null)
    .map((row) => convertTransaction(row, fxRates))
    .filter((row): row is TransactionRow => row !== null);
  const transactions: DashboardTransaction[] = scopedRows.map((row) => ({
    accountId: row.account_id,
    bookedAt: row.booked_at,
    direction: row.direction,
    amountCents: row.amount_cents,
    category: row.category,
    isExcludedFromCashflow: Boolean(row.is_excluded_from_cashflow),
  }));

  const month = scopedRows.at(-1)?.booked_at.slice(0, 7) ?? new Date().toISOString().slice(0, 7);

  const privateAssets = getPrivateAssetsSumCents(scope);
  const summary = computeDashboardSummary(accounts, transactions, month, privateAssets.totalCents);
  const interPersonBalanceCents =
    scope.type === 'person'
      ? (getInterPersonBalancesWithDb(db).find((balance) => balance.personId === scope.personId)
          ?.netReceivableCents ?? 0)
      : 0;
  summary.netWorthCents += interPersonBalanceCents;
  const milestoneProgress = getMilestoneProgress(summary.netWorthCents);
  const investmentCapacity = computeInvestmentCapacity(
    transactions,
    month,
    summary.liquidAssetsCents
  );
  recordWealthSnapshot(scope, month, {
    netWorthCents: summary.netWorthCents,
    liquidAssetsCents: summary.liquidAssetsCents,
    investedAssetsCents: summary.investedAssetsCents,
    debtCents: summary.debtCents,
    incomeCents: summary.monthInflowCents,
    expensesCents: summary.monthOutflowCents,
    savingsCents: summary.monthSavingsCents,
  });
  const wealthHistory = getWealthHistory(scope);

  return {
    personName: scopeLabel,
    month,
    summary,
    recentTransactions: scopedRows
      .slice(-6)
      .reverse()
      .map((row) => ({
        id: row.id,
        label: row.label,
        category: row.category ?? 'Non classe',
        bookedAt: row.booked_at,
        direction: row.direction,
        amountCents: row.amount_cents,
      })),
    milestoneProgress,
    investmentCapacity,
    wealthHistory,
    interPersonBalanceCents,
  };
}

function convertTransaction(
  row: TransactionRow,
  fxRates: ReadonlyArray<CurrencyRate>
): TransactionRow | null {
  const conversion = convertCurrencyCents(
    row.amount_cents,
    row.currency,
    'EUR',
    row.booked_at,
    fxRates
  );
  return conversion ? { ...row, amount_cents: conversion.amountCents, currency: 'EUR' } : null;
}

function emptyDashboardData(): DashboardData {
  return {
    personName: 'Aucune donnee',
    month: new Date().toISOString().slice(0, 7),
    summary: {
      netWorthCents: 0,
      liquidAssetsCents: 0,
      investedAssetsCents: 0,
      debtCents: 0,
      monthInflowCents: 0,
      monthOutflowCents: 0,
      monthSavingsCents: 0,
      trailingTwelveMonthInflowCents: 0,
      trailingTwelveMonthOutflowCents: 0,
      trailingTwelveMonthSavingsCents: 0,
      trailingTwelveMonthSavingsRate: null,
      cashflowCoverageMonths: 0,
      latestTransactionDate: null,
      allocation: [
        { label: 'Liquidites', valueCents: 0, share: 0 },
        { label: 'Investi', valueCents: 0, share: 0 },
        { label: 'Dette', valueCents: 0, share: 0 },
      ],
    },
    recentTransactions: [],
    milestoneProgress: getMilestoneProgress(0),
    investmentCapacity: computeInvestmentCapacity([], new Date().toISOString().slice(0, 7), 0),
    wealthHistory: { points: [], hasMissingMonths: false },
    interPersonBalanceCents: 0,
  };
}

function allocateTransaction(row: TransactionRow, scope: DataScope): TransactionRow | null {
  if (scope.type === 'family') return row;
  if (
    row.payer_person_id !== null &&
    row.counterparty_person_id !== null &&
    row.counterparty_pct !== null
  ) {
    const share = calculateCounterpartyShareCents(row.amount_cents, row.counterparty_pct);
    if (scope.personId === row.counterparty_person_id) return { ...row, amount_cents: share };
    if (scope.personId === row.payer_person_id)
      return { ...row, amount_cents: row.amount_cents - share };
    return null;
  }
  return row.person_id === scope.personId ? row : null;
}
