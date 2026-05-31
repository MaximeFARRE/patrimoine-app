import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';
import {
  computeCashflowSummary,
  type CashflowSummary,
  type CashflowTransaction,
} from '../../lib/domain/cashflow';

type DBTransactionRow = {
  booked_at: string;
  label: string;
  category: string | null;
  direction: 'inflow' | 'outflow';
  amount_cents: number;
};

export function getCashflowData(
  monthsCount: number = 12
): CashflowSummary & { activeMonth: string } {
  migrateDatabase();
  const db = getDb();

  const rows = db
    .prepare(
      `
      SELECT booked_at, label, category, direction, amount_cents
      FROM transactions
      ORDER BY booked_at ASC
    `
    )
    .all() as DBTransactionRow[];

  const transactions: CashflowTransaction[] = rows.map((row) => ({
    bookedAt: row.booked_at,
    label: row.label,
    category: row.category,
    direction: row.direction,
    amountCents: row.amount_cents,
  }));

  // Find the last transaction month as anchor, default to current month
  const lastTxDate = rows.at(-1)?.booked_at;
  const activeMonth = lastTxDate ? lastTxDate.slice(0, 7) : new Date().toISOString().slice(0, 7);

  const summary = computeCashflowSummary(transactions, activeMonth, monthsCount);

  return {
    ...summary,
    activeMonth,
  };
}
