import { getDb } from '../../lib/db/client';
import { getFxRatesWithDb } from '../../lib/db/fx';
import { migrateDatabase } from '../../lib/db/migrations';
import {
  computeCashflowSummary,
  type CashflowSummary,
  type CashflowTransaction,
} from '../../lib/domain/cashflow';
import { convertCurrencyCents } from '../../lib/domain/currency';
import type { DataScope } from '../../lib/domain/scope';
import { calculateCounterpartyShareCents } from '../sharing/service';

type DBTransactionRow = {
  booked_at: string;
  label: string;
  category: string | null;
  direction: 'inflow' | 'outflow';
  amount_cents: number;
  is_excluded_from_cashflow: number;
  person_id: number;
  payer_person_id: number | null;
  counterparty_person_id: number | null;
  counterparty_pct: number | null;
  currency: string;
};

export function getCashflowData(
  monthsCount: number = 12,
  scope: DataScope = { type: 'family' }
): CashflowSummary & { activeMonth: string; monthsCount: 12 | 24 } {
  migrateDatabase();
  const db = getDb();
  const fxRates = getFxRatesWithDb(db);
  const allRows = db
    .prepare(
      `
      SELECT transactions.booked_at, transactions.label, transactions.category,
        transactions.direction, transactions.amount_cents,
        transactions.is_excluded_from_cashflow, transactions.person_id,
        accounts.currency,
        shared_transactions.payer_person_id, shared_transactions.counterparty_person_id,
        shared_transactions.counterparty_pct
      FROM transactions
      JOIN accounts ON accounts.id = transactions.account_id
      LEFT JOIN shared_transactions ON shared_transactions.transaction_id = transactions.id
      ORDER BY transactions.booked_at ASC
    `
    )
    .all() as DBTransactionRow[];
  const rows = allRows
    .map((row) => allocateRowToScope(row, scope))
    .filter((row): row is DBTransactionRow => row !== null)
    .flatMap((row) => {
      const conversion = convertCurrencyCents(
        row.amount_cents,
        row.currency,
        'EUR',
        row.booked_at,
        fxRates
      );
      return conversion ? [{ ...row, amount_cents: conversion.amountCents, currency: 'EUR' }] : [];
    });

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

function allocateRowToScope(row: DBTransactionRow, scope: DataScope): DBTransactionRow | null {
  if (scope.type === 'family') return row;
  if (
    row.payer_person_id !== null &&
    row.counterparty_person_id !== null &&
    row.counterparty_pct !== null
  ) {
    const counterpartyShare = calculateCounterpartyShareCents(
      row.amount_cents,
      row.counterparty_pct
    );
    if (scope.personId === row.counterparty_person_id) {
      return { ...row, amount_cents: counterpartyShare };
    }
    if (scope.personId === row.payer_person_id) {
      return { ...row, amount_cents: row.amount_cents - counterpartyShare };
    }
    return null;
  }
  return row.person_id === scope.personId ? row : null;
}
