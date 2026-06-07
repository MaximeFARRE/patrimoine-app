import { getDb } from '../../lib/db/client';
import type { DataScope } from '../../lib/domain/scope';
import { scopedHref, type SearchResultItem } from './search-types';

type AssetRow = {
  id: number;
  symbol: string;
  name: string;
  asset_type: string;
};

type ImportRow = {
  id: number;
  source: string;
  original_filename: string | null;
  row_count: number;
  status: string;
};

export function searchAssets(
  like: string,
  scope: DataScope,
  scopeValue: string
): SearchResultItem[] {
  const rows = getDb()
    .prepare(
      `
      SELECT DISTINCT assets.id, assets.symbol, assets.name, assets.asset_type
      FROM assets
      ${scope.type === 'person' ? 'JOIN transactions ON transactions.asset_id = assets.id' : ''}
      WHERE (assets.symbol LIKE ? OR assets.name LIKE ? OR assets.asset_type LIKE ?)
        ${scope.type === 'person' ? 'AND transactions.person_id = ?' : ''}
      ORDER BY assets.symbol
      LIMIT 8
      `
    )
    .all(
      ...(scope.type === 'person' ? [like, like, like, scope.personId] : [like, like, like])
    ) as AssetRow[];

  return rows.map((row) => ({
    id: `asset:${row.id}`,
    type: 'asset',
    label: `${row.symbol} · ${row.name}`,
    description: row.asset_type,
    href: scopedHref('/portefeuille', scopeValue),
  }));
}

export function searchImports(
  like: string,
  scope: DataScope,
  scopeValue: string
): SearchResultItem[] {
  const rows = getDb()
    .prepare(
      `
      SELECT DISTINCT
        import_batches.id,
        import_batches.source,
        import_batches.original_filename,
        import_batches.row_count,
        import_batches.status
      FROM import_batches
      ${scope.type === 'person' ? 'JOIN import_rows ON import_rows.import_batch_id = import_batches.id JOIN transactions ON transactions.id = import_rows.transaction_id' : ''}
      WHERE (
        import_batches.source LIKE ?
        OR import_batches.original_filename LIKE ?
        OR import_batches.status LIKE ?
      )
      ${scope.type === 'person' ? 'AND transactions.person_id = ?' : ''}
      ORDER BY import_batches.imported_at DESC, import_batches.id DESC
      LIMIT 8
      `
    )
    .all(
      ...(scope.type === 'person' ? [like, like, like, scope.personId] : [like, like, like])
    ) as ImportRow[];

  return rows.map((row) => ({
    id: `import:${row.id}`,
    type: 'import',
    label: row.original_filename ?? row.source,
    description: `${row.source} · ${row.row_count} lignes · ${row.status}`,
    href: scopedHref('/parametres', scopeValue, { tab: 'donnees' }),
  }));
}
