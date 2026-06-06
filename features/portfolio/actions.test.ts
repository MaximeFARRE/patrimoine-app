import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updatePortfolioTransactionAction } from './actions';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

describe('portfolio server actions', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;

    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice'), (2, 'Maxime')").run();
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, institution)
      VALUES
        (1, 1, 'Trade Republic CTO', 'brokerage', 'EUR', 'Trade Republic'),
        (2, 2, 'Trade Republic PEA', 'brokerage', 'EUR', 'Trade Republic')
      `
    ).run();
    db.prepare(
      `
      INSERT INTO assets (id, symbol, name, asset_type, currency)
      VALUES
        (1, 'CNE100000296', 'BYD', 'action', 'EUR'),
        (2, 'FR0013412020', 'ETF PEA', 'etf', 'EUR')
      `
    ).run();
    db.prepare(
      `
      INSERT INTO transactions (
        id, account_id, person_id, booked_at, label, category, direction, amount_cents,
        transaction_type, asset_id, quantity, unit_price_cents, fees_cents, source
      )
      VALUES (
        1, 1, 1, '2026-06-01', 'Achat BYD', 'Investissement', 'outflow', 534300,
        'ACHAT', 1, 59.568898, 8970, 100, 'trade_republic'
      )
      `
    ).run();
  });

  it('updates a portfolio transaction and can move it to another account', async () => {
    const formData = new FormData();
    formData.append('transactionId', '1');
    formData.append('accountId', '2');
    formData.append('bookedAt', '2026-06-02');
    formData.append('label', 'Achat BYD corrigé');
    formData.append('transactionType', 'ACHAT');
    formData.append('assetId', '1');
    formData.append('quantity', '59.568898');
    formData.append('unitPrice', '9.94');
    formData.append('fees', '1');
    formData.append('amount', '593.11');

    await updatePortfolioTransactionAction(formData);

    const transaction = db
      .prepare(
        `
        SELECT account_id, person_id, booked_at, label, category, direction, amount_cents,
          transaction_type, quantity, unit_price_cents, fees_cents, source
        FROM transactions
        WHERE id = 1
        `
      )
      .get() as {
      account_id: number;
      person_id: number;
      booked_at: string;
      label: string;
      category: string;
      direction: string;
      amount_cents: number;
      transaction_type: string;
      quantity: number;
      unit_price_cents: number;
      fees_cents: number;
      source: string;
    };

    expect(transaction).toEqual({
      account_id: 2,
      person_id: 2,
      booked_at: '2026-06-02',
      label: 'Achat BYD corrigé',
      category: 'Epargne',
      direction: 'outflow',
      amount_cents: 59311,
      transaction_type: 'ACHAT',
      quantity: 59.568898,
      unit_price_cents: 994,
      fees_cents: 100,
      source: 'trade_republic',
    });
  });
});
