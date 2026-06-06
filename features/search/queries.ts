import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';
import { scopePersonWhere, type DataScope } from '../../lib/domain/scope';
import { searchAccounts, searchTransactions } from './account-transaction-search';
import { searchAssets, searchImports } from './asset-import-search';
import { scopedHref, type SearchPageData, type SearchResultItem } from './search-types';

type CategoryRow = {
  category: string;
  transaction_count: number;
};

export function getSearchPageData(
  searchParams: { q?: string },
  scope: DataScope,
  scopeValue: string
): SearchPageData {
  migrateDatabase();

  const q = searchParams.q?.trim() ?? '';
  if (!q) {
    return { q, results: [] };
  }

  const like = `%${q}%`;
  const results = [
    ...searchAccounts(like, scope, scopeValue),
    ...searchTransactions(like, scope, scopeValue),
    ...searchAssets(like, scope, scopeValue),
    ...searchCategories(like, scope, scopeValue, q),
    ...searchImports(like, scope, scopeValue),
  ];

  return { q, results };
}

function searchCategories(
  like: string,
  scope: DataScope,
  scopeValue: string,
  q: string
): SearchResultItem[] {
  const scopeFilter = scopePersonWhere(scope, 'person_id');
  const rows = getDb()
    .prepare(
      `
      SELECT category, COUNT(*) AS transaction_count
      FROM transactions
      WHERE category IS NOT NULL
        AND category LIKE ?
        ${scopeFilter.sql ? `AND ${scopeFilter.sql}` : ''}
      GROUP BY category
      ORDER BY transaction_count DESC, category
      LIMIT 8
      `
    )
    .all(like, ...scopeFilter.params) as CategoryRow[];

  return rows.map((row) => ({
    id: `category:${row.category}`,
    type: 'category',
    label: row.category,
    description: `${row.transaction_count} transactions`,
    href: scopedHref('/transactions', scopeValue, { q }),
  }));
}
