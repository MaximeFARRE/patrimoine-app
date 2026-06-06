import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';

type AccountExportRow = {
  id: number;
  person_name: string;
  name: string;
  account_type: string;
  currency: string;
  institution: string | null;
  opening_balance_cents: number;
  created_at: string;
};

type TransactionExportRow = {
  id: number;
  booked_at: string;
  person_name: string;
  account_name: string;
  label: string;
  category: string | null;
  direction: string;
  amount_cents: number;
  source: string;
};

export function getAccountsCsv(): string {
  migrateDatabase();
  const rows = getDb()
    .prepare(
      `
      SELECT
        accounts.id,
        persons.display_name AS person_name,
        accounts.name,
        accounts.account_type,
        accounts.currency,
        accounts.institution,
        accounts.opening_balance_cents,
        accounts.created_at
      FROM accounts
      JOIN persons ON persons.id = accounts.person_id
      ORDER BY persons.display_name, accounts.name
      `
    )
    .all() as AccountExportRow[];

  return toCsv(
    [
      'id',
      'person_name',
      'name',
      'account_type',
      'currency',
      'institution',
      'opening_balance_cents',
      'created_at',
    ],
    rows
  );
}

export function getTransactionsCsv(): string {
  migrateDatabase();
  const rows = getDb()
    .prepare(
      `
      SELECT
        transactions.id,
        transactions.booked_at,
        persons.display_name AS person_name,
        accounts.name AS account_name,
        transactions.label,
        transactions.category,
        transactions.direction,
        transactions.amount_cents,
        transactions.source
      FROM transactions
      JOIN persons ON persons.id = transactions.person_id
      JOIN accounts ON accounts.id = transactions.account_id
      ORDER BY transactions.booked_at DESC, transactions.id DESC
      `
    )
    .all() as TransactionExportRow[];

  return toCsv(
    [
      'id',
      'booked_at',
      'person_name',
      'account_name',
      'label',
      'category',
      'direction',
      'amount_cents',
      'source',
    ],
    rows
  );
}

function toCsv<T extends Record<string, unknown>>(headers: Array<keyof T & string>, rows: T[]) {
  return [
    headers.join(','),
    ...rows.map((row) => headers.map((header) => escapeCsvCell(row[header])).join(',')),
  ].join('\n');
}

function escapeCsvCell(value: unknown): string {
  const text = String(value ?? '');
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
