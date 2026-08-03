import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import { getAccountDetailPageData } from '../accounts/queries';
import { importLinxeaDocumentWithDb, previewLinxeaDocumentWithDb } from './linxea-import-service';
import { linxeaTestDocument as document } from './linxea-test-fixture';

describe('Linxea import service', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    db.exec(readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8'));
    db.prepare("INSERT INTO persons(id, display_name) VALUES (1, 'Alice')").run();
    globalThis.patrimoineDb = db;
  });

  it('imports a contract, reconciles positions and skips a second import', () => {
    const first = importLinxeaDocumentWithDb(
      db,
      document,
      'linxea.pdf',
      { action: 'create' },
      { personId: 1 }
    );
    const second = importLinxeaDocumentWithDb(
      db,
      document,
      'linxea.pdf',
      { action: 'map', accountId: first.mappedAccountId! },
      { personId: 1 }
    );

    expect(first).toMatchObject({ inserted: 7, duplicates: 0 });
    expect(second).toMatchObject({ inserted: 0, duplicates: 7 });
    expect(db.prepare('SELECT account_type, institution FROM accounts').get()).toEqual({
      account_type: 'life_insurance',
      institution: 'Linxea / Spirica',
    });
    expect(
      db
        .prepare(
          "SELECT SUM(CASE direction WHEN 'inflow' THEN amount_cents ELSE -amount_cents END) AS cash FROM transactions"
        )
        .get()
    ).toEqual({ cash: 0 });
    expect(
      db
        .prepare(
          "SELECT amount_cents, fees_cents FROM transactions WHERE category = 'Frais de gestion assurance-vie'"
        )
        .get()
    ).toEqual({ amount_cents: 0, fees_cents: 5_000 });
    expect(
      db
        .prepare(
          `
          SELECT assets.symbol,
            SUM(CASE transaction_type WHEN 'ACHAT' THEN quantity ELSE -quantity END) AS quantity
          FROM transactions JOIN assets ON assets.id = transactions.asset_id
          WHERE transaction_type IN ('ACHAT', 'VENTE')
          GROUP BY assets.symbol ORDER BY assets.symbol
          `
        )
        .all()
    ).toEqual([
      { symbol: 'LINXEA-FONDS-EURO-NG', quantity: 5100 },
      { symbol: 'SCPI00000001', quantity: 9.9 },
    ]);

    const account = getAccountDetailPageData(first.mappedAccountId!, {
      type: 'person',
      personId: 1,
    });
    expect(account?.investmentPerformance).toMatchObject({
      currentValueCents: 1_014_900,
      netContributionsCents: 1_000_000,
      gainCents: 14_900,
    });
  });

  it('preselects the account already mapped to the contract', () => {
    const imported = importLinxeaDocumentWithDb(
      db,
      document,
      'linxea.pdf',
      { action: 'create' },
      { personId: 1 }
    );
    const preview = previewLinxeaDocumentWithDb(db, document, { personId: 1 });

    expect(preview.mappedAccountId).toBe(imported.mappedAccountId);
    expect(preview.duplicateCount).toBe(7);
  });
});
