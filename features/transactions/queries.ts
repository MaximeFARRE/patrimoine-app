import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';
import { scopePersonWhere, type DataScope } from '../../lib/domain/scope';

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
  source: string;
  is_excluded_from_cashflow: number;
  account_id: number;
  account_name: string;
  payer_person_id: number | null;
  counterparty_person_id: number | null;
  counterparty_pct: number | null;
  allocation_source: 'manual' | 'rule' | null;
  settlement_id: number | null;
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
  source: string;
  isExcludedFromCashflow: boolean;
  accountId: number;
  accountName: string;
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
  const filters = normalizeFilters(searchParams);
  const where: string[] = [];
  const params: Array<number | string> = [];
  const personFilter = scopePersonWhere(scope, 'transactions.person_id');

  if (personFilter.sql) {
    where.push(personFilter.sql);
    params.push(...personFilter.params);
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
        transactions.source,
        transactions.is_excluded_from_cashflow,
        transactions.account_id,
        accounts.name AS account_name,
        shared_transactions.payer_person_id,
        shared_transactions.counterparty_person_id,
        shared_transactions.counterparty_pct,
        shared_transactions.allocation_source,
        inter_person_entries.id AS settlement_id
      FROM transactions
      JOIN accounts ON accounts.id = transactions.account_id
      LEFT JOIN shared_transactions ON shared_transactions.transaction_id = transactions.id
      LEFT JOIN inter_person_entries ON inter_person_entries.transaction_id = transactions.id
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
      ${scope.type === 'person' ? 'WHERE person_id = ?' : ''}
      ORDER BY name
    `
    )
    .all(...(scope.type === 'person' ? [scope.personId] : [])) as AccountFilterRow[];
  const transactions = transactionRows.map(toTransactionPageItem);
  const people = db
    .prepare('SELECT id, display_name AS displayName FROM persons ORDER BY display_name, id')
    .all() as TransactionsPageData['people'];
  const creditAccounts = db
    .prepare("SELECT id, name FROM accounts WHERE account_type = 'loan' ORDER BY name")
    .all() as AccountFilterRow[];

  return {
    accounts,
    people,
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

function toTransactionPageItem(row: TransactionRow): TransactionPageItem {
  return {
    id: row.id,
    bookedAt: row.booked_at,
    label: row.label,
    category: row.category ?? 'Non classe',
    direction: row.direction,
    amountCents: row.amount_cents,
    source: row.source,
    isExcludedFromCashflow: Boolean(row.is_excluded_from_cashflow),
    accountId: row.account_id,
    accountName: row.account_name,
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
        totals.inflowCents += transaction.amountCents;
        totals.netCents += transaction.amountCents;
      } else {
        totals.outflowCents += transaction.amountCents;
        totals.netCents -= transaction.amountCents;
      }

      return totals;
    },
    { inflowCents: 0, outflowCents: 0, netCents: 0, count: 0 }
  );
}
