import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  addInterPersonEntryWithDb,
  applySharingRulesToTransactionWithDb,
  createSharingRuleWithDb,
  getInterPersonBalancesWithDb,
  getSharedTransactionWithDb,
  shareTransactionWithDb,
} from './service';

describe('transaction sharing', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    db.exec(readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8'));
    db.prepare("INSERT INTO persons(id, display_name) VALUES (1, 'Maxime'), (2, 'Père')").run();
    db.prepare(
      "INSERT INTO accounts(id, person_id, name, account_type) VALUES (1, 1, 'Courant', 'checking'), (2, 1, 'Crédit', 'loan')"
    ).run();
  });

  it('backfills a rule, applies it later and protects manual allocations', () => {
    insertTransaction(1, 'Prlv prêt étudiant ref 111', 8_342);
    insertTransaction(2, 'PRLV PRET ETUDIANT REFERENCE 222', 8_342);
    shareTransactionWithDb(db, {
      transactionId: 2,
      payerPersonId: 1,
      counterpartyPersonId: 2,
      counterpartyPct: 25,
    });

    const result = createSharingRuleWithDb(db, {
      transactionId: 1,
      name: 'Prêt étudiant',
      payerPersonId: 1,
      counterpartyPersonId: 2,
      counterpartyPct: 50,
      linkedCreditAccountId: 2,
      backfill: true,
    });
    expect(result.matchedHistoryCount).toBe(1);
    expect(getSharedTransactionWithDb(db, 2)?.counterpartyPct).toBe(25);

    insertTransaction(3, 'Prlv prêt étudiant réf 333', 11_821);
    expect(applySharingRulesToTransactionWithDb(db, 3)).toBe(true);
    expect(getSharedTransactionWithDb(db, 3)?.counterpartyShareCents).toBe(5_911);
    expect(applySharingRulesToTransactionWithDb(db, 3)).toBe(false);
  });

  it('combines advances, settlements and adjustments into a zero-sum balance', () => {
    insertTransaction(1, 'Mensualité', 110_000);
    shareTransactionWithDb(db, {
      transactionId: 1,
      payerPersonId: 1,
      counterpartyPersonId: 2,
      counterpartyPct: 50,
    });
    addInterPersonEntryWithDb(db, {
      entryDate: '2026-01-15',
      creditorPersonId: 1,
      debtorPersonId: 2,
      amountCents: 40_000,
      entryType: 'settlement',
    });
    addInterPersonEntryWithDb(db, {
      entryDate: '2026-01-20',
      creditorPersonId: 2,
      debtorPersonId: 1,
      amountCents: 5_000,
      entryType: 'adjustment',
    });

    const balances = getInterPersonBalancesWithDb(db);
    expect(balances.find((item) => item.personId === 1)?.netReceivableCents).toBe(10_000);
    expect(balances.find((item) => item.personId === 2)?.netReceivableCents).toBe(-10_000);
    expect(balances.reduce((sum, item) => sum + item.netReceivableCents, 0)).toBe(0);
  });

  function insertTransaction(id: number, label: string, amountCents: number): void {
    db.prepare(
      `INSERT INTO transactions(
        id, account_id, person_id, booked_at, label, category, direction, amount_cents
      ) VALUES (?, 1, 1, '2026-01-10', ?, 'Remboursement crédit', 'outflow', ?)`
    ).run(id, label, amountCents);
  }
});
