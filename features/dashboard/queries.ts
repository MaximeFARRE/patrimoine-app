import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';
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
};

type TransactionRow = {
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
  const person = db.prepare('SELECT id, display_name FROM persons ORDER BY id LIMIT 1').get() as
    | PersonRow
    | undefined;

  if (!person && scope.type === 'person') {
    return emptyDashboardData();
  }

  const accountRows = db
    .prepare(
      `
      SELECT id, account_type, opening_balance_cents, cash_balance_cents
      FROM accounts
      ORDER BY id
    `
    )
    .all() as AccountRow[];

  const transactionRows = db
    .prepare(
      `
      SELECT transactions.account_id, transactions.booked_at, transactions.label,
        transactions.direction, transactions.amount_cents, transactions.category,
        transactions.is_excluded_from_cashflow, transactions.person_id,
        shared_transactions.payer_person_id, shared_transactions.counterparty_person_id,
        shared_transactions.counterparty_pct
      FROM transactions
      LEFT JOIN shared_transactions ON shared_transactions.transaction_id = transactions.id
      ORDER BY transactions.booked_at, transactions.id
    `
    )
    .all() as TransactionRow[];

  const valuations = getSecuritiesValuations(scope);

  const accounts: DashboardAccount[] = accountRows.flatMap((row) => {
    const pct = getAccountScopeOwnershipPctWithDb(db, row.id, scope);
    if (pct <= 0) return [];
    return [
      {
        id: row.id,
        accountType: row.account_type,
        openingBalanceCents: Math.round((row.opening_balance_cents * pct) / 100),
        cashBalanceCents:
          row.cash_balance_cents === null ? null : Math.round((row.cash_balance_cents * pct) / 100),
        securitiesValuationCents: valuations.get(row.id) ?? 0,
      },
    ];
  });

  const scopedRows = transactionRows
    .map((row) => allocateTransaction(row, scope))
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
