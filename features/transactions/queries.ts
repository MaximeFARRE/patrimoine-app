import { getDb } from '../../lib/db/client';
import { getFxRatesWithDb } from '../../lib/db/fx';
import { migrateDatabase } from '../../lib/db/migrations';
import { convertCurrencyCents, type CurrencyRate } from '../../lib/domain/currency';
import type { DataScope } from '../../lib/domain/scope';
import {
  calculateCounterpartyShareCents,
  getAccountScopeOwnershipPctWithDb,
} from '../sharing/service';

type SearchParams = {
  accountId?: string;
  direction?: string;
  q?: string;
};

type AccountFilterRow = {
  id: number;
  name: string;
};

type TransactionRow = {
  id: number;
  booked_at: string;
  label: string;
  category: string | null;
  direction: 'inflow' | 'outflow';
  amount_cents: number;
  fees_cents: number;
  source: string;
  is_excluded_from_cashflow: number;
  account_id: number;
  account_name: string;
  person_id: number;
  payer_person_id: number | null;
  counterparty_person_id: number | null;
  counterparty_pct: number | null;
  allocation_source: 'manual' | 'rule' | null;
  settlement_id: number | null;
  currency: string;
};

export type TransactionFilters = {
  accountId: number | null;
  direction: 'all' | 'inflow' | 'outflow';
  q: string;
};

export type TransactionPageItem = {
  id: number;
  bookedAt: string;
  label: string;
  category: string;
  direction: 'inflow' | 'outflow';
  amountCents: number;
  scopeAmountCents: number;
  scopeAmountNativeCents: number;
  displayAmountCents: number;
  displayAmountNativeCents: number;
  currency: string;
  isFxMissing: boolean;
  source: string;
  isExcludedFromCashflow: boolean;
  isInKindFee: boolean;
  accountId: number;
  accountName: string;
  personId: number;
  sharing: {
    payerPersonId: number;
    counterpartyPersonId: number;
    counterpartyPct: number;
    automatic: boolean;
  } | null;
  isSettlement: boolean;
};

export type TransactionsPageData = {
  accounts: AccountFilterRow[];
  people: Array<{ id: number; displayName: string }>;
  creditAccounts: AccountFilterRow[];
  filters: TransactionFilters;
  transactions: TransactionPageItem[];
  totals: {
    inflowCents: number;
    outflowCents: number;
    netCents: number;
    count: number;
  };
};

export function getTransactionsPageData(
  searchParams: SearchParams,
  scope: DataScope = { type: 'family' }
): TransactionsPageData {
  migrateDatabase();
  const db = getDb();
  const fxRates = getFxRatesWithDb(db);
  const filters = normalizeFilters(searchParams);
  const where: string[] = [];
  const params: Array<number | string> = [];
  if (scope.type === 'person') {
    where.push(
      '(transactions.person_id = ? OR shared_transactions.payer_person_id = ? OR shared_transactions.counterparty_person_id = ?)'
    );
    params.push(scope.personId, scope.personId, scope.personId);
  }

  if (filters.accountId !== null) {
    where.push('transactions.account_id = ?');
    params.push(filters.accountId);
  }

  if (filters.direction !== 'all') {
    where.push('transactions.direction = ?');
    params.push(filters.direction);
  }

  if (filters.q.length > 0) {
    where.push(
      '(transactions.label LIKE ? OR transactions.category LIKE ? OR accounts.name LIKE ?)'
    );
    const query = `%${filters.q}%`;
    params.push(query, query, query);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const transactionRows = db
    .prepare(
      `
      SELECT
        transactions.id,
        transactions.booked_at,
        transactions.label,
        transactions.category,
        transactions.direction,
        transactions.amount_cents,
        transactions.fees_cents,
        transactions.person_id,
        transactions.source,
        transactions.is_excluded_from_cashflow,
        transactions.account_id,
        accounts.name AS account_name,
        accounts.currency,
        shared_transactions.payer_person_id,
        shared_transactions.counterparty_person_id,
        shared_transactions.counterparty_pct,
        shared_transactions.allocation_source,
        inter_person_entries.id AS settlement_id
      FROM transactions
      JOIN accounts ON accounts.id = transactions.account_id
      LEFT JOIN shared_transactions ON shared_transactions.transaction_id = transactions.id
      LEFT JOIN inter_person_entries ON inter_person_entries.transaction_id = transactions.id
        OR (
          inter_person_entries.transfer_group_id IS NOT NULL
          AND inter_person_entries.transfer_group_id = transactions.transfer_group_id
        )
      ${whereSql}
      ORDER BY transactions.booked_at DESC, transactions.id DESC
      LIMIT 100
    `
    )
    .all(...params) as TransactionRow[];

  const accounts = db
    .prepare(
      `
      SELECT id, name
      FROM accounts
      ORDER BY name
    `
    )
    .all() as AccountFilterRow[];
  const scopedAccounts = accounts.filter(
    (account) => getAccountScopeOwnershipPctWithDb(db, account.id, scope) > 0
  );
  const transactions = transactionRows.map((row) => toTransactionPageItem(row, scope, fxRates));
  const people = db
    .prepare('SELECT id, display_name AS displayName FROM persons ORDER BY display_name, id')
    .all() as TransactionsPageData['people'];
  const sharingSetting = db
    .prepare('SELECT person_a_id, person_b_id FROM sharing_settings WHERE id = 1')
    .get() as { person_a_id: number; person_b_id: number } | undefined;
  const sharingPeople = sharingSetting
    ? people.filter((person) =>
        [sharingSetting.person_a_id, sharingSetting.person_b_id].includes(person.id)
      )
    : [];
  const creditAccounts = db
    .prepare("SELECT id, name FROM accounts WHERE account_type = 'loan' ORDER BY name")
    .all() as AccountFilterRow[];

  return {
    accounts: scopedAccounts,
    people: sharingPeople,
    creditAccounts,
    filters,
    transactions,
    totals: computeTotals(transactions),
  };
}

function normalizeFilters(searchParams: SearchParams): TransactionFilters {
  const accountId = searchParams.accountId ? Number(searchParams.accountId) : null;
  const direction =
    searchParams.direction === 'inflow' || searchParams.direction === 'outflow'
      ? searchParams.direction
      : 'all';

  return {
    accountId: Number.isFinite(accountId) ? accountId : null,
    direction,
    q: searchParams.q?.trim() ?? '',
  };
}

function toTransactionPageItem(
  row: TransactionRow,
  scope: DataScope,
  fxRates: ReadonlyArray<CurrencyRate>
): TransactionPageItem {
  let scopeAmountNativeCents = row.amount_cents;
  if (
    scope.type === 'person' &&
    row.payer_person_id !== null &&
    row.counterparty_person_id !== null &&
    row.counterparty_pct !== null
  ) {
    const share = calculateCounterpartyShareCents(row.amount_cents, row.counterparty_pct);
    scopeAmountNativeCents =
      scope.personId === row.counterparty_person_id ? share : row.amount_cents - share;
  }
  const conversion = convertCurrencyCents(
    scopeAmountNativeCents,
    row.currency,
    'EUR',
    row.booked_at,
    fxRates
  );
  const isInKindFee = row.category === 'Frais de gestion assurance-vie' && row.fees_cents > 0;
  const displayAmountNativeCents = isInKindFee ? row.fees_cents : scopeAmountNativeCents;
  const displayConversion = convertCurrencyCents(
    displayAmountNativeCents,
    row.currency,
    'EUR',
    row.booked_at,
    fxRates
  );
  return {
    id: row.id,
    bookedAt: row.booked_at,
    label: row.label,
    category: row.category ?? 'Non classe',
    direction: row.direction,
    amountCents: row.amount_cents,
    scopeAmountCents: conversion?.amountCents ?? 0,
    scopeAmountNativeCents,
    displayAmountCents: displayConversion?.amountCents ?? 0,
    displayAmountNativeCents,
    currency: row.currency,
    isFxMissing: conversion === null,
    source: row.source,
    isExcludedFromCashflow: Boolean(row.is_excluded_from_cashflow),
    isInKindFee,
    accountId: row.account_id,
    accountName: row.account_name,
    personId: row.person_id,
    sharing:
      row.payer_person_id !== null &&
      row.counterparty_person_id !== null &&
      row.counterparty_pct !== null
        ? {
            payerPersonId: row.payer_person_id,
            counterpartyPersonId: row.counterparty_person_id,
            counterpartyPct: row.counterparty_pct,
            automatic: row.allocation_source === 'rule',
          }
        : null,
    isSettlement: row.settlement_id !== null,
  };
}

function computeTotals(transactions: TransactionPageItem[]): TransactionsPageData['totals'] {
  return transactions.reduce(
    (totals, transaction) => {
      totals.count += 1;

      if (transaction.isExcludedFromCashflow) {
        return totals;
      }

      if (transaction.direction === 'inflow') {
        totals.inflowCents += transaction.scopeAmountCents;
        totals.netCents += transaction.scopeAmountCents;
      } else {
        totals.outflowCents += transaction.scopeAmountCents;
        totals.netCents -= transaction.scopeAmountCents;
      }

      return totals;
    },
    { inflowCents: 0, outflowCents: 0, netCents: 0, count: 0 }
  );
}
