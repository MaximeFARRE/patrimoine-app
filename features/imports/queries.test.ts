import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import { getBankinCategoryMappings } from './queries';

describe('imports queries', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;
  });

  it('lists detected Bankin categories with automatic fallbacks', () => {
    insertBankinRow({
      category: 'Supermarche',
      parentCategory: 'Alimentation et restau.',
    });
    insertBankinRow({
      category: 'Categorie inconnue',
      parentCategory: 'Parent inconnu',
    });

    expect(getBankinCategoryMappings()).toEqual([
      {
        id: null,
        sourceCategory: 'Supermarche',
        sourceParentCategory: 'Alimentation et restau.',
        automaticCategory: 'Courses',
        targetCategory: 'Courses',
        transactionCount: 1,
      },
      {
        id: null,
        sourceCategory: 'Categorie inconnue',
        sourceParentCategory: 'Parent inconnu',
        automaticCategory: 'Parent inconnu',
        targetCategory: 'Parent inconnu',
        transactionCount: 1,
      },
    ]);
  });

  it('uses saved mappings for detected categories', () => {
    insertBankinRow({
      category: 'Supermarche',
      parentCategory: 'Alimentation et restau.',
    });
    db.prepare(
      `
      INSERT INTO category_mappings(source, source_category, source_parent_category, target_category)
      VALUES ('bankin', 'Supermarche', 'Alimentation et restau.', 'Alimentation familiale')
      `
    ).run();

    expect(getBankinCategoryMappings()).toMatchObject([
      {
        sourceCategory: 'Supermarche',
        sourceParentCategory: 'Alimentation et restau.',
        automaticCategory: 'Courses',
        targetCategory: 'Alimentation familiale',
        transactionCount: 1,
      },
    ]);
  });

  function insertBankinRow({
    category,
    parentCategory,
  }: {
    category: string;
    parentCategory: string;
  }) {
    const batch = db
      .prepare(
        `
        INSERT INTO import_batches(source, original_filename, row_count)
        VALUES ('bankin', 'bankin.csv', 1)
        `
      )
      .run();
    db.prepare(
      `
      INSERT INTO import_rows(import_batch_id, row_index, normalized_hash, raw_json)
      VALUES (?, 1, ?, ?)
      `
    ).run(
      Number(batch.lastInsertRowid),
      `${parentCategory}-${category}`,
      JSON.stringify({
        'Category Name': category,
        'Parent Category Name': parentCategory,
      })
    );
  }
});
