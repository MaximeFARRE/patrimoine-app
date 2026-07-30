import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { closeDb, getDb } from '../../lib/db/client';
import {
  getWealthHistory,
  recordWealthSnapshot,
  type WealthSnapshotMetrics,
} from './snapshot-service';

function metrics(netWorthCents: number, savingsCents = 10000): WealthSnapshotMetrics {
  return {
    netWorthCents,
    liquidAssetsCents: 50000,
    investedAssetsCents: netWorthCents - 50000,
    debtCents: 0,
    incomeCents: 300000,
    expensesCents: 300000 - savingsCents,
    savingsCents,
  };
}

describe('wealth snapshot service', () => {
  beforeEach(() => {
    closeDb();
    const db = new Database(':memory:');
    db.exec(readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8'));
    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice'), (2, 'Bob')").run();
    globalThis.patrimoineDb = db;
  });

  afterEach(() => closeDb());

  it('updates the same family month idempotently', () => {
    recordWealthSnapshot({ type: 'family' }, '2026-06', metrics(100000));
    recordWealthSnapshot({ type: 'family' }, '2026-06', metrics(125000, 15000));

    const count = getDb()
      .prepare("SELECT COUNT(*) AS count FROM wealth_snapshots WHERE scope_type = 'family'")
      .get() as { count: number };
    const history = getWealthHistory({ type: 'family' });

    expect(count.count).toBe(1);
    expect(history.points[0].netWorthCents).toBe(125000);
    expect(history.points[0].savingsCents).toBe(15000);
  });

  it('isolates family and person histories', () => {
    recordWealthSnapshot({ type: 'family' }, '2026-06', metrics(300000));
    recordWealthSnapshot({ type: 'person', personId: 1 }, '2026-06', metrics(100000));
    recordWealthSnapshot({ type: 'person', personId: 2 }, '2026-06', metrics(200000));

    expect(getWealthHistory({ type: 'family' }).points.map((point) => point.netWorthCents)).toEqual(
      [300000]
    );
    expect(
      getWealthHistory({ type: 'person', personId: 1 }).points.map((point) => point.netWorthCents)
    ).toEqual([100000]);
    expect(
      getWealthHistory({ type: 'person', personId: 2 }).points.map((point) => point.netWorthCents)
    ).toEqual([200000]);
  });

  it('computes cumulative savings and reports missing months', () => {
    recordWealthSnapshot({ type: 'family' }, '2026-01', metrics(100000, 10000));
    recordWealthSnapshot({ type: 'family' }, '2026-03', metrics(130000, -5000));

    const history = getWealthHistory({ type: 'family' });

    expect(history.points.map((point) => point.month)).toEqual(['2026-01', '2026-03']);
    expect(history.points.map((point) => point.cumulativeSavingsCents)).toEqual([10000, 5000]);
    expect(history.hasMissingMonths).toBe(true);
  });
});
