import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';
import {
  computeCashflowSummary,
  type CashflowSummary,
  type CashflowTransaction,
} from '../../lib/domain/cashflow';
import { scopePersonWhere, type DataScope } from '../../lib/domain/scope';

type DBTransactionRow = {
  booked_at: string;
  label: string;
  category: string | null;
  direction: 'inflow' | 'outflow';
  amount_cents: number;
  is_excluded_from_cashflow: number;
};

export function getCashflowData(
  monthsCount: number = 12,
  scope: DataScope = { type: 'family' }
): CashflowSummary & { activeMonth: string; monthsCount: 12 | 24 } {
  migrateDatabase();
  const db = getDb();
  const personFilter = scopePersonWhere(scope, 'person_id');
  const personWhere = personFilter.sql ? `WHERE ${personFilter.sql}` : '';

  const rows = db
    .prepare(
      `
      SELECT booked_at, label, category, direction, amount_cents, is_excluded_from_cashflow
      FROM transactions
      ${personWhere}
      ORDER BY booked_at ASC
    `
    )
    .all(...personFilter.params) as DBTransactionRow[];

  const transactions: CashflowTransaction[] = rows.map((row) => ({
    bookedAt: row.booked_at,
    label: row.label,
    category: row.category,
    direction: row.direction,
    amountCents: row.amount_cents,
    isExcludedFromCashflow: Boolean(row.is_excluded_from_cashflow),
  }));

  // Find the last transaction month as anchor, default to current month
  const lastTxDate = rows.at(-1)?.booked_at;
  const activeMonth = lastTxDate ? lastTxDate.slice(0, 7) : new Date().toISOString().slice(0, 7);

  const summary = computeCashflowSummary(transactions, activeMonth, monthsCount);

  return {
    ...summary,
    activeMonth,
    monthsCount: monthsCount === 24 ? 24 : 12,
  };
}
