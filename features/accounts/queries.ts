import { getDb } from "@/lib/db/client";
import { migrateDatabase } from "@/lib/db/migrations";

type AccountRow = {
  id: number;
  name: string;
  account_type: string;
  currency: string;
  institution: string | null;
  opening_balance_cents: number;
  transaction_balance_cents: number | null;
  transaction_count: number;
  latest_transaction_date: string | null;
};

type TransactionRow = {
  id: number;
  booked_at: string;
  label: string;
  category: string | null;
  direction: "inflow" | "outflow";
  amount_cents: number;
  account_name: string;
  account_type: string;
};

export type AccountListItem = {
  id: number;
  name: string;
  type: string;
  currency: string;
  institution: string;
  balanceCents: number;
  transactionCount: number;
  latestTransactionDate: string | null;
};

export type TransactionListItem = {
  id: number;
  bookedAt: string;
  label: string;
  category: string;
  direction: "inflow" | "outflow";
  amountCents: number;
  accountName: string;
  accountType: string;
};

export type AccountsPageData = {
  accounts: AccountListItem[];
  recentTransactions: TransactionListItem[];
  totals: {
    totalBalanceCents: number;
    liquidBalanceCents: number;
    investedBalanceCents: number;
    debtCents: number;
  };
};

const LIQUID_TYPES = new Set(["checking", "savings"]);
const INVESTED_TYPES = new Set(["brokerage", "real_estate", "private_equity", "business"]);
const DEBT_TYPES = new Set(["loan"]);

export function getAccountsPageData(): AccountsPageData {
  migrateDatabase();
  const db = getDb();

  const accountRows = db
    .prepare(
      `
      SELECT
        accounts.id,
        accounts.name,
        accounts.account_type,
        accounts.currency,
        accounts.institution,
        accounts.opening_balance_cents,
        COALESCE(SUM(
          CASE transactions.direction
            WHEN 'inflow' THEN transactions.amount_cents
            WHEN 'outflow' THEN -transactions.amount_cents
            ELSE 0
          END
        ), 0) AS transaction_balance_cents,
        COUNT(transactions.id) AS transaction_count,
        MAX(transactions.booked_at) AS latest_transaction_date
      FROM accounts
      LEFT JOIN transactions ON transactions.account_id = accounts.id
      GROUP BY accounts.id
      ORDER BY accounts.account_type, accounts.name
    `,
    )
    .all() as AccountRow[];

  const recentRows = db
    .prepare(
      `
      SELECT
        transactions.id,
        transactions.booked_at,
        transactions.label,
        transactions.category,
        transactions.direction,
        transactions.amount_cents,
        accounts.name AS account_name,
        accounts.account_type
      FROM transactions
      JOIN accounts ON accounts.id = transactions.account_id
      ORDER BY transactions.booked_at DESC, transactions.id DESC
      LIMIT 12
    `,
    )
    .all() as TransactionRow[];

  const accounts = accountRows.map(toAccountListItem);

  return {
    accounts,
    recentTransactions: recentRows.map((row) => ({
      id: row.id,
      bookedAt: row.booked_at,
      label: row.label,
      category: row.category ?? "Non classe",
      direction: row.direction,
      amountCents: row.amount_cents,
      accountName: row.account_name,
      accountType: row.account_type,
    })),
    totals: computeTotals(accounts),
  };
}

function toAccountListItem(row: AccountRow): AccountListItem {
  return {
    id: row.id,
    name: row.name,
    type: row.account_type,
    currency: row.currency,
    institution: row.institution ?? "Non renseigne",
    balanceCents: row.opening_balance_cents + (row.transaction_balance_cents ?? 0),
    transactionCount: row.transaction_count,
    latestTransactionDate: row.latest_transaction_date,
  };
}

function computeTotals(accounts: AccountListItem[]): AccountsPageData["totals"] {
  return accounts.reduce(
    (totals, account) => {
      totals.totalBalanceCents += account.balanceCents;

      if (LIQUID_TYPES.has(account.type)) {
        totals.liquidBalanceCents += account.balanceCents;
      }

      if (INVESTED_TYPES.has(account.type)) {
        totals.investedBalanceCents += account.balanceCents;
      }

      if (DEBT_TYPES.has(account.type) && account.balanceCents < 0) {
        totals.debtCents += Math.abs(account.balanceCents);
      }

      return totals;
    },
    {
      totalBalanceCents: 0,
      liquidBalanceCents: 0,
      investedBalanceCents: 0,
      debtCents: 0,
    },
  );
}
