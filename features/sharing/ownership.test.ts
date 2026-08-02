import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  calculateCounterpartyShareCents,
  getAccountOwnershipsWithDb,
  getAccountScopeOwnershipPctWithDb,
  normalizeSharingLabel,
  saveAccountOwnershipsWithDb,
} from './service';

describe('account ownerships', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    db.exec(readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8'));
    db.prepare("INSERT INTO persons(id, display_name) VALUES (1, 'Maxime'), (2, 'Père')").run();
    db.prepare(
      "INSERT INTO accounts(id, person_id, name, account_type) VALUES (1, 1, 'PEA-PME', 'brokerage')"
    ).run();
  });

  it('falls back to the technical owner and saves explicit ownerships', () => {
    expect(getAccountOwnershipsWithDb(db, 1).map((owner) => owner.ownershipPct)).toEqual([100, 0]);
    saveAccountOwnershipsWithDb(db, 1, [
      { personId: 1, ownershipPct: 50 },
      { personId: 2, ownershipPct: 50 },
    ]);
    expect(getAccountScopeOwnershipPctWithDb(db, 1, { type: 'person', personId: 1 })).toBe(50);
    expect(getAccountScopeOwnershipPctWithDb(db, 1, { type: 'person', personId: 2 })).toBe(50);
    expect(getAccountScopeOwnershipPctWithDb(db, 1, { type: 'family' })).toBe(100);
    expect(() =>
      saveAccountOwnershipsWithDb(db, 1, [
        { personId: 1, ownershipPct: 60 },
        { personId: 2, ownershipPct: 30 },
      ])
    ).toThrow('100 %');
  });

  it('normalizes variable references and rounds shares to cents', () => {
    expect(normalizeSharingLabel('Échéance Prêt 123 - Référence 9988')).toBe(
      normalizeSharingLabel('echeance pret 456 ref 1122')
    );
    expect(calculateCounterpartyShareCents(110_001, 50)).toBe(55_001);
  });
});
