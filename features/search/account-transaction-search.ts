import { getDb } from '../../lib/db/client';
import { scopePersonWhere, type DataScope } from '../../lib/domain/scope';
import { scopedHref, type SearchResultItem } from './search-types';

type AccountRow = {
  id: number;
  name: string;
  account_type: string;
  institution: string | null;
};

type TransactionRow = {
  id: number;
  label: string;
  booked_at: string;
  category: string | null;
  account_name: string;
};

export function searchAccounts(
  like: string,
  scope: DataScope,
  scopeValue: string
): SearchResultItem[] {
  const scopeFilter = scopePersonWhere(scope, 'person_id');
  const rows = getDb()
    .prepare(
      `
      SELECT id, name, account_type, institution
      FROM accounts
      WHERE (name LIKE ? OR institution LIKE ? OR account_type LIKE ?)
        ${scopeFilter.sql ? `AND ${scopeFilter.sql}` : ''}
      ORDER BY name
      LIMIT 8
      `
    )
    .all(like, like, like, ...scopeFilter.params) as AccountRow[];

  return rows.map((row) => ({
    id: `account:${row.id}`,
    type: 'account',
    label: row.name,
    description: `${row.institution ?? 'Institution inconnue'} · ${row.account_type}`,
    href: scopedHref(`/comptes/${row.id}`, scopeValue),
  }));
}

export function searchTransactions(
  like: string,
  scope: DataScope,
  scopeValue: string
): SearchResultItem[] {
  const scopeFilter = scopePersonWhere(scope, 'transactions.person_id');
  const rows = getDb()
    .prepare(
      `
      SELECT
        transactions.id,
        transactions.label,
        transactions.booked_at,
        transactions.category,
        accounts.name AS account_name
      FROM transactions
      JOIN accounts ON accounts.id = transactions.account_id
      WHERE (
        transactions.label LIKE ?
        OR transactions.category LIKE ?
        OR accounts.name LIKE ?
      )
      ${scopeFilter.sql ? `AND ${scopeFilter.sql}` : ''}
      ORDER BY transactions.booked_at DESC, transactions.id DESC
      LIMIT 8
      `
    )
    .all(like, like, like, ...scopeFilter.params) as TransactionRow[];

  return rows.map((row) => ({
    id: `transaction:${row.id}`,
    type: 'transaction',
    label: row.label,
    description: `${row.booked_at} · ${row.account_name} · ${row.category ?? 'Non classe'}`,
    href: scopedHref('/transactions', scopeValue, { q: row.label }),
  }));
}
