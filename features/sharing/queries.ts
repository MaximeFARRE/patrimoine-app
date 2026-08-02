import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';
import { getInterPersonBalancesWithDb } from './service';

export type SharingOverview = {
  people: Array<{ id: number; displayName: string }>;
  sharingPeople: Array<{ id: number; displayName: string }>;
  balances: Array<{ personId: number; displayName: string; netReceivableCents: number }>;
  rules: Array<{
    id: number;
    name: string;
    accountName: string;
    counterpartyPct: number;
    isActive: boolean;
  }>;
  history: Array<{
    id: string;
    date: string;
    label: string;
    amountCents: number;
    creditorPersonId: number;
    debtorPersonId: number;
    kind: 'shared' | 'settlement' | 'adjustment';
    automatic: boolean;
  }>;
  creditAccounts: Array<{ id: number; name: string }>;
};

export function getSharingOverview(): SharingOverview {
  migrateDatabase();
  const db = getDb();
  const people = db
    .prepare('SELECT id, display_name AS displayName FROM persons ORDER BY display_name, id')
    .all() as SharingOverview['people'];
  const setting = db
    .prepare('SELECT person_a_id, person_b_id FROM sharing_settings WHERE id = 1')
    .get() as { person_a_id: number; person_b_id: number } | undefined;
  const sharingPeople = setting
    ? people.filter((person) => [setting.person_a_id, setting.person_b_id].includes(person.id))
    : [];
  const rules = db
    .prepare(
      `
      SELECT transaction_sharing_rules.id, transaction_sharing_rules.name,
        accounts.name AS accountName, transaction_sharing_rules.counterparty_pct AS counterpartyPct,
        transaction_sharing_rules.is_active AS isActive
      FROM transaction_sharing_rules
      JOIN accounts ON accounts.id = transaction_sharing_rules.account_id
      ORDER BY transaction_sharing_rules.is_active DESC, transaction_sharing_rules.name
      `
    )
    .all()
    .map((row) => {
      const item = row as Omit<SharingOverview['rules'][number], 'isActive'> & { isActive: number };
      return { ...item, isActive: Boolean(item.isActive) };
    });
  const sharedHistory = db
    .prepare(
      `
      SELECT transactions.id, transactions.booked_at, transactions.label,
        transactions.amount_cents, shared_transactions.payer_person_id,
        shared_transactions.counterparty_person_id, shared_transactions.counterparty_pct,
        shared_transactions.allocation_source
      FROM shared_transactions
      JOIN transactions ON transactions.id = shared_transactions.transaction_id
      `
    )
    .all() as Array<{
    id: number;
    booked_at: string;
    label: string;
    amount_cents: number;
    payer_person_id: number;
    counterparty_person_id: number;
    counterparty_pct: number;
    allocation_source: 'manual' | 'rule';
  }>;
  const entryHistory = db
    .prepare(
      `
      SELECT inter_person_entries.*, transactions.amount_cents AS transaction_amount_cents
      FROM inter_person_entries
      LEFT JOIN transactions ON transactions.id = inter_person_entries.transaction_id
      `
    )
    .all() as Array<{
    id: number;
    entry_date: string;
    creditor_person_id: number;
    debtor_person_id: number;
    amount_cents: number;
    entry_type: 'settlement' | 'adjustment';
    note: string | null;
    transaction_amount_cents: number | null;
  }>;
  const history: SharingOverview['history'] = [
    ...sharedHistory.map((row) => ({
      id: `shared-${row.id}`,
      date: row.booked_at,
      label: row.label,
      amountCents: Math.round((row.amount_cents * row.counterparty_pct) / 100),
      creditorPersonId: row.payer_person_id,
      debtorPersonId: row.counterparty_person_id,
      kind: 'shared' as const,
      automatic: row.allocation_source === 'rule',
    })),
    ...entryHistory.map((row) => ({
      id: `entry-${row.id}`,
      date: row.entry_date,
      label: row.note ?? (row.entry_type === 'settlement' ? 'Règlement' : 'Ajustement'),
      amountCents: row.transaction_amount_cents ?? row.amount_cents,
      creditorPersonId: row.creditor_person_id,
      debtorPersonId: row.debtor_person_id,
      kind: row.entry_type,
      automatic: false,
    })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    .slice(0, 20);
  const creditAccounts = db
    .prepare("SELECT id, name FROM accounts WHERE account_type = 'loan' ORDER BY name")
    .all() as SharingOverview['creditAccounts'];

  return {
    people,
    sharingPeople,
    balances: getInterPersonBalancesWithDb(db),
    rules,
    history,
    creditAccounts,
  };
}
