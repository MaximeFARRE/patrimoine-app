import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';

import { resolveBankinCategory, type BankinCategoryMapping } from './bankin-parser';

type ImportBatchRow = {
  id: number;
  source: string;
  imported_at: string;
  original_filename: string | null;
  row_count: number;
  status: string;
};

type ImportRowRaw = {
  raw_json: string;
};

type CategoryMappingRow = {
  id: number;
  source_category: string;
  source_parent_category: string;
  target_category: string;
};

export type ImportBatchItem = {
  id: number;
  source: string;
  importedAt: string;
  filename: string;
  rowCount: number;
  status: string;
};

export type BankinCategoryMappingItem = {
  id: number | null;
  sourceCategory: string;
  sourceParentCategory: string;
  automaticCategory: string;
  targetCategory: string;
  transactionCount: number;
};

export function getRecentImportBatches(): ImportBatchItem[] {
  migrateDatabase();
  const rows = getDb()
    .prepare(
      `
      SELECT id, source, imported_at, original_filename, row_count, status
      FROM import_batches
      ORDER BY imported_at DESC, id DESC
      LIMIT 10
    `
    )
    .all() as ImportBatchRow[];

  return rows.map((row) => ({
    id: row.id,
    source: row.source,
    importedAt: row.imported_at,
    filename: row.original_filename ?? 'Fichier inconnu',
    rowCount: row.row_count,
    status: row.status,
  }));
}

export function getBankinCategoryMappings(): BankinCategoryMappingItem[] {
  migrateDatabase();
  const db = getDb();
  const mappings = getStoredBankinCategoryMappings();
  const mappingBySource = new Map(
    mappings.map((mapping) => [
      mappingKey(mapping.sourceParentCategory, mapping.sourceCategory),
      mapping,
    ])
  );
  const observedCategories = getObservedBankinCategories(db);

  return observedCategories.map((observed) => {
    const key = mappingKey(observed.sourceParentCategory, observed.sourceCategory);
    const mapping = mappingBySource.get(key);
    const categoryMappings = mappings.map(toParserMapping);

    return {
      id: mapping?.id ?? null,
      sourceCategory: observed.sourceCategory,
      sourceParentCategory: observed.sourceParentCategory,
      automaticCategory: resolveBankinCategory(
        observed.sourceParentCategory,
        observed.sourceCategory,
        []
      ),
      targetCategory:
        mapping?.targetCategory ??
        resolveBankinCategory(
          observed.sourceParentCategory,
          observed.sourceCategory,
          categoryMappings
        ),
      transactionCount: observed.transactionCount,
    };
  });
}

function getStoredBankinCategoryMappings(): Array<{
  id: number;
  sourceCategory: string;
  sourceParentCategory: string;
  targetCategory: string;
}> {
  const rows = getDb()
    .prepare(
      `
      SELECT id, source_category, source_parent_category, target_category
      FROM category_mappings
      WHERE source = 'bankin'
      ORDER BY source_parent_category, source_category
    `
    )
    .all() as CategoryMappingRow[];

  return rows.map((row) => ({
    id: row.id,
    sourceCategory: row.source_category,
    sourceParentCategory: row.source_parent_category,
    targetCategory: row.target_category,
  }));
}

function getObservedBankinCategories(db = getDb()): Array<{
  sourceCategory: string;
  sourceParentCategory: string;
  transactionCount: number;
}> {
  const rows = db
    .prepare(
      `
      SELECT import_rows.raw_json
      FROM import_rows
      JOIN import_batches ON import_batches.id = import_rows.import_batch_id
      WHERE import_batches.source = 'bankin'
      ORDER BY import_rows.id DESC
    `
    )
    .all() as ImportRowRaw[];
  const categories = new Map<
    string,
    { sourceCategory: string; sourceParentCategory: string; transactionCount: number }
  >();

  for (const row of rows) {
    const raw = parseRawImportRow(row.raw_json);
    const sourceCategory = cleanText(raw['Category Name']);
    const sourceParentCategory = cleanText(raw['Parent Category Name']);
    const jsonCategory = cleanText(raw.categoryName);
    const jsonParent = cleanText(raw.parentName);
    const categoryName = sourceCategory || jsonCategory;
    const parentCategoryName = sourceParentCategory || jsonParent;

    if (!categoryName && !parentCategoryName) {
      continue;
    }

    const key = mappingKey(parentCategoryName, categoryName);
    const existing = categories.get(key);
    if (existing) {
      existing.transactionCount += 1;
    } else {
      categories.set(key, {
        sourceCategory: categoryName,
        sourceParentCategory: parentCategoryName,
        transactionCount: 1,
      });
    }
  }

  return [...categories.values()].sort((a, b) => {
    const parentCompare = a.sourceParentCategory.localeCompare(b.sourceParentCategory);
    return parentCompare === 0 ? a.sourceCategory.localeCompare(b.sourceCategory) : parentCompare;
  });
}

function parseRawImportRow(rawJson: string): Record<string, string> {
  try {
    return JSON.parse(rawJson) as Record<string, string>;
  } catch {
    return {};
  }
}

function toParserMapping(mapping: {
  sourceCategory: string;
  sourceParentCategory: string;
  targetCategory: string;
}): BankinCategoryMapping {
  return {
    sourceCategory: mapping.sourceCategory,
    sourceParentCategory: mapping.sourceParentCategory,
    targetCategory: mapping.targetCategory,
  };
}

function mappingKey(sourceParentCategory: string, sourceCategory: string): string {
  return `${sourceParentCategory}\u0000${sourceCategory}`;
}

function cleanText(value: string | undefined): string {
  return String(value ?? '').trim();
}

export function getExistingAssets(): Array<{ id: number; symbol: string; name: string }> {
  migrateDatabase();
  return getDb().prepare('SELECT id, symbol, name FROM assets ORDER BY symbol').all() as Array<{
    id: number;
    symbol: string;
    name: string;
  }>;
}
