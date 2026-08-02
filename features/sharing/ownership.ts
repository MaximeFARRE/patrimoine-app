import type Database from 'better-sqlite3';

import type { DataScope } from '../../lib/domain/scope';

export type AccountOwnership = {
  personId: number;
  displayName: string;
  ownershipPct: number;
};

export function getAccountOwnershipsWithDb(
  db: Database.Database,
  accountId: number
): AccountOwnership[] {
  const account = db.prepare('SELECT person_id FROM accounts WHERE id = ?').get(accountId) as
    | { person_id: number }
    | undefined;
  if (!account) return [];

  const rows = db
    .prepare(
      `
      SELECT persons.id AS personId, persons.display_name AS displayName,
        account_ownerships.ownership_pct AS ownershipPct
      FROM persons
      LEFT JOIN account_ownerships
        ON account_ownerships.person_id = persons.id
        AND account_ownerships.account_id = ?
      ORDER BY persons.display_name, persons.id
      `
    )
    .all(accountId) as Array<{
    personId: number;
    displayName: string;
    ownershipPct: number | null;
  }>;
  const hasExplicitOwnerships = rows.some((row) => row.ownershipPct !== null);

  return rows.map((row) => ({
    personId: row.personId,
    displayName: row.displayName,
    ownershipPct: hasExplicitOwnerships
      ? (row.ownershipPct ?? 0)
      : row.personId === account.person_id
        ? 100
        : 0,
  }));
}

export function getAccountScopeOwnershipPctWithDb(
  db: Database.Database,
  accountId: number,
  scope: DataScope
): number {
  if (scope.type === 'family') return 100;
  return (
    getAccountOwnershipsWithDb(db, accountId).find((owner) => owner.personId === scope.personId)
      ?.ownershipPct ?? 0
  );
}

export function saveAccountOwnershipsWithDb(
  db: Database.Database,
  accountId: number,
  ownerships: Array<{ personId: number; ownershipPct: number }>
): void {
  const total = ownerships.reduce((sum, owner) => sum + owner.ownershipPct, 0);
  if (ownerships.some((owner) => owner.ownershipPct < 0 || owner.ownershipPct > 100)) {
    throw new Error('Chaque quote-part doit être comprise entre 0 et 100 %.');
  }
  if (Math.abs(total - 100) > 0.0001) {
    throw new Error('La somme des quote-parts doit être égale à 100 %.');
  }
  if (!db.prepare('SELECT 1 FROM accounts WHERE id = ?').get(accountId)) {
    throw new Error('Compte introuvable.');
  }

  const save = db.transaction(() => {
    db.prepare('DELETE FROM account_ownerships WHERE account_id = ?').run(accountId);
    const insert = db.prepare(
      'INSERT INTO account_ownerships(account_id, person_id, ownership_pct) VALUES (?, ?, ?)'
    );
    for (const owner of ownerships) {
      if (owner.ownershipPct > 0) insert.run(accountId, owner.personId, owner.ownershipPct);
    }
  });
  save();
}
