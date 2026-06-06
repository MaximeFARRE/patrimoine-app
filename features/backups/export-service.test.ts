import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import { getAccountsCsv, getTransactionsCsv } from './export-service';

describe('export service', () => {
  beforeEach(() => {
    const db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;

    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice')").run();
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, institution, opening_balance_cents)
      VALUES (10, 1, 'Compte, Alice', 'checking', 'EUR', 'Banque "Demo"', 150000)
      `
    ).run();
    db.prepare(
      `
      INSERT INTO transactions (account_id, person_id, booked_at, label, category, direction, amount_cents, source)
      VALUES (10, 1, '2026-06-01', 'Salaire "Alice"', 'Revenus', 'inflow', 300000, 'manual')
      `
    ).run();
  });

  it('exports accounts without local filesystem paths', () => {
    const csv = getAccountsCsv();

    expect(csv).toContain('"Compte, Alice"');
    expect(csv).toContain('"Banque ""Demo"""');
    expect(csv).not.toContain(process.cwd());
  });

  it('exports transactions with escaped values', () => {
    const csv = getTransactionsCsv();

    expect(csv).toContain('"Salaire ""Alice"""');
    expect(csv).toContain('account_name,label,category');
    expect(csv).not.toContain('/Users/');
  });
});
