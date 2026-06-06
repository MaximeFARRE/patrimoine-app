import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';

export type PersonListItem = {
  id: number;
  displayName: string;
  accountCount: number;
  transactionCount: number;
  latestTransactionDate: string | null;
};

type PersonRow = {
  id: number;
  display_name: string;
  account_count: number;
  transaction_count: number;
  latest_transaction_date: string | null;
};

export function getPeoplePageData(): { people: PersonListItem[] } {
  migrateDatabase();

  const rows = getDb()
    .prepare(
      `
      SELECT
        persons.id,
        persons.display_name,
        COUNT(DISTINCT accounts.id) AS account_count,
        COUNT(DISTINCT transactions.id) AS transaction_count,
        MAX(transactions.booked_at) AS latest_transaction_date
      FROM persons
      LEFT JOIN accounts ON accounts.person_id = persons.id
      LEFT JOIN transactions ON transactions.person_id = persons.id
      GROUP BY persons.id
      ORDER BY persons.display_name, persons.id
      `
    )
    .all() as PersonRow[];

  return {
    people: rows.map((row) => ({
      id: row.id,
      displayName: row.display_name,
      accountCount: row.account_count,
      transactionCount: row.transaction_count,
      latestTransactionDate: row.latest_transaction_date,
    })),
  };
}
