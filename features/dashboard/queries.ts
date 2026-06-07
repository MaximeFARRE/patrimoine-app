import { migrateDatabase } from '@/lib/db/migrations';
import { getDb } from '@/lib/db/client';
import {
  computeDashboardSummary,
  type DashboardAccount,
  type DashboardSummary,
  type DashboardTransaction,
} from '@/lib/domain/dashboard';
import { scopePersonWhere, type DataScope } from '@/lib/domain/scope';
import { getMilestoneProgress, type MilestoneProgress } from '@/lib/domain/milestones';
import { getPrivateAssetsSumCents } from '../private-assets/queries';
import { getSecuritiesValuations } from '../portfolio/queries';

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
};

type RecentTransactionRow = TransactionRow & {
  label: string;
  category: string | null;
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
};

export function getDashboardData(scope: DataScope, scopeLabel: string): DashboardData {
  migrateDatabase();
  const db = getDb();
  const personFilter = scopePersonWhere(scope, 'person_id');
  const personWhere = personFilter.sql ? `WHERE ${personFilter.sql}` : '';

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
      ${personWhere}
      ORDER BY id
    `
    )
    .all(...personFilter.params) as AccountRow[];

  const transactionRows = db
    .prepare(
      `
      SELECT account_id, booked_at, direction, amount_cents, category, is_excluded_from_cashflow
      FROM transactions
      ${personWhere}
      ORDER BY booked_at
    `
    )
    .all(...personFilter.params) as TransactionRow[];

  const recentRows = db
    .prepare(
      `
      SELECT account_id, booked_at, label, category, direction, amount_cents
      FROM transactions
      ${personWhere}
      ORDER BY booked_at DESC, id DESC
      LIMIT 6
    `
    )
    .all(...personFilter.params) as RecentTransactionRow[];

  const valuations = getSecuritiesValuations(scope);

  const accounts: DashboardAccount[] = accountRows.map((row) => ({
    id: row.id,
    accountType: row.account_type,
    openingBalanceCents: row.opening_balance_cents,
    cashBalanceCents: row.cash_balance_cents,
    securitiesValuationCents: valuations.get(row.id) ?? 0,
  }));

  const transactions: DashboardTransaction[] = transactionRows.map((row) => ({
    accountId: row.account_id,
    bookedAt: row.booked_at,
    direction: row.direction,
    amountCents: row.amount_cents,
    category: row.category,
    isExcludedFromCashflow: Boolean(row.is_excluded_from_cashflow),
  }));

  const month =
    transactionRows.at(-1)?.booked_at.slice(0, 7) ?? new Date().toISOString().slice(0, 7);

  const summary = computeDashboardSummary(accounts, transactions, month);
  const privateAssets = getPrivateAssetsSumCents(scope);

  // Integrate private assets into dashboard aggregates
  summary.investedAssetsCents += privateAssets.totalCents;
  summary.netWorthCents += privateAssets.totalCents;

  const totalAlloc =
    Math.max(summary.liquidAssetsCents, 0) +
    Math.max(summary.investedAssetsCents, 0) +
    Math.max(summary.debtCents, 0);

  summary.allocation = [
    {
      label: 'Liquidites',
      valueCents: Math.max(summary.liquidAssetsCents, 0),
      share: totalAlloc > 0 ? Math.max(summary.liquidAssetsCents, 0) / totalAlloc : 0,
    },
    {
      label: 'Investi',
      valueCents: Math.max(summary.investedAssetsCents, 0),
      share: totalAlloc > 0 ? Math.max(summary.investedAssetsCents, 0) / totalAlloc : 0,
    },
    {
      label: 'Dette',
      valueCents: Math.max(summary.debtCents, 0),
      share: totalAlloc > 0 ? Math.max(summary.debtCents, 0) / totalAlloc : 0,
    },
  ];

  const milestoneProgress = getMilestoneProgress(summary.netWorthCents);

  return {
    personName: scopeLabel,
    month,
    summary,
    recentTransactions: recentRows.map((row) => ({
      label: row.label,
      category: row.category ?? 'Non classe',
      bookedAt: row.booked_at,
      direction: row.direction,
      amountCents: row.amount_cents,
    })),
    milestoneProgress,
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
  };
}
