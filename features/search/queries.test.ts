import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import { getSearchPageData } from './queries';

describe('search queries', () => {
  beforeEach(() => {
    const db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;

    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice'), (2, 'Bob')").run();
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, institution)
      VALUES
        (10, 1, 'Compte Alice', 'checking', 'EUR', 'Boursorama'),
        (20, 2, 'Compte Bob', 'checking', 'EUR', 'Fortuneo')
      `
    ).run();
    db.prepare(
      `
      INSERT INTO assets (id, symbol, name, asset_type, currency)
      VALUES
        (1, 'CW8', 'Amundi World', 'etf', 'EUR'),
        (2, 'AAPL', 'Apple', 'action', 'USD')
      `
    ).run();
    db.prepare(
      `
      INSERT INTO transactions (
        id, account_id, person_id, booked_at, label, category, direction, amount_cents, source, asset_id
      )
      VALUES
        (100, 10, 1, '2026-06-01', 'Salaire Alice', 'Revenus', 'inflow', 300000, 'manual', 1),
        (200, 20, 2, '2026-06-02', 'Salaire Bob', 'Revenus', 'inflow', 250000, 'bankin', 2)
      `
    ).run();
    db.prepare(
      `
      INSERT INTO import_batches (id, source, original_filename, row_count, status)
      VALUES (1, 'bankin', 'bob-bankin.csv', 1, 'committed')
      `
    ).run();
    db.prepare(
      `
      INSERT INTO import_rows (import_batch_id, row_index, normalized_hash, raw_json, transaction_id)
      VALUES (1, 0, 'hash-bob', '{}', 200)
      `
    ).run();
  });

  it('returns scoped account, transaction, asset and category results', () => {
    const data = getSearchPageData({ q: 'Alice' }, { type: 'person', personId: 1 }, 'person:1');

    expect(data.results.map((result) => result.label)).toEqual(['Compte Alice', 'Salaire Alice']);
    expect(data.results.every((result) => result.href.includes('scope=person%3A1'))).toBe(true);
  });

  it('filters scoped assets and imports by owning transactions', () => {
    const aliceAssets = getSearchPageData(
      { q: 'Apple' },
      { type: 'person', personId: 1 },
      'person:1'
    );
    const familyAssets = getSearchPageData({ q: 'Apple' }, { type: 'family' }, 'family');
    const aliceImports = getSearchPageData(
      { q: 'bankin' },
      { type: 'person', personId: 1 },
      'person:1'
    );
    const bobImports = getSearchPageData(
      { q: 'bankin' },
      { type: 'person', personId: 2 },
      'person:2'
    );

    expect(aliceAssets.results).toEqual([]);
    expect(familyAssets.results.map((result) => result.label)).toEqual(['AAPL · Apple']);
    expect(aliceImports.results).toEqual([]);
    expect(bobImports.results.map((result) => result.label)).toEqual(['bob-bankin.csv']);
  });

  it('returns no results for an empty query', () => {
    expect(getSearchPageData({ q: '   ' }, { type: 'family' }, 'family')).toEqual({
      q: '',
      results: [],
    });
  });
});
