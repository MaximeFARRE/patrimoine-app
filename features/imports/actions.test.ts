import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { saveBankinCategoryMappingAction } from './actions';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

describe('imports server actions', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;
  });

  it('saves and updates a Bankin category mapping', async () => {
    await saveMapping('Supermarche', 'Alimentation', 'Courses');
    await saveMapping('Supermarche', 'Alimentation', 'Alimentation familiale');

    const rows = db
      .prepare(
        `
        SELECT source, source_category, source_parent_category, target_category
        FROM category_mappings
        `
      )
      .all();

    expect(rows).toEqual([
      {
        source: 'bankin',
        source_category: 'Supermarche',
        source_parent_category: 'Alimentation',
        target_category: 'Alimentation familiale',
      },
    ]);
  });

  it('rejects an empty target category', async () => {
    await expect(saveMapping('Supermarche', 'Alimentation', '')).rejects.toThrow(
      'Categorie cible obligatoire.'
    );
  });
});

async function saveMapping(
  sourceCategory: string,
  sourceParentCategory: string,
  targetCategory: string
) {
  const formData = new FormData();
  formData.append('sourceCategory', sourceCategory);
  formData.append('sourceParentCategory', sourceParentCategory);
  formData.append('targetCategory', targetCategory);

  await saveBankinCategoryMappingAction(formData);
}
