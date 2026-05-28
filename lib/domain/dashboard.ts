export type AccountKind = "checking" | "savings" | "brokerage" | "loan" | "real_estate" | "private_equity" | "business";

export type DashboardAccount = {
  id: number;
  accountType: AccountKind | string;
  openingBalanceCents: number;
};

export type DashboardTransaction = {
  accountId: number;
  bookedAt: string;
  direction: "inflow" | "outflow";
  amountCents: number;
};

export type DashboardSummary = {
  netWorthCents: number;
  liquidAssetsCents: number;
  investedAssetsCents: number;
  debtCents: number;
  monthInflowCents: number;
  monthOutflowCents: number;
  monthSavingsCents: number;
};

const LIQUID_ACCOUNT_TYPES = new Set(["checking", "savings"]);
const INVESTED_ACCOUNT_TYPES = new Set(["brokerage", "real_estate", "private_equity", "business"]);
const DEBT_ACCOUNT_TYPES = new Set(["loan"]);

export function computeAccountBalances(
  accounts: DashboardAccount[],
  transactions: DashboardTransaction[],
): Map<number, number> {
  const balances = new Map(accounts.map((account) => [account.id, account.openingBalanceCents]));

  for (const transaction of transactions) {
    const currentBalance = balances.get(transaction.accountId) ?? 0;
    const signedAmount = transaction.direction === "inflow" ? transaction.amountCents : -transaction.amountCents;
    balances.set(transaction.accountId, currentBalance + signedAmount);
  }

  return balances;
}

export function computeDashboardSummary(
  accounts: DashboardAccount[],
  transactions: DashboardTransaction[],
  month: string,
): DashboardSummary {
  const balances = computeAccountBalances(accounts, transactions);
  let liquidAssetsCents = 0;
  let investedAssetsCents = 0;
  let debtCents = 0;

  for (const account of accounts) {
    const balance = balances.get(account.id) ?? 0;

    if (LIQUID_ACCOUNT_TYPES.has(account.accountType)) {
      liquidAssetsCents += balance;
    }

    if (INVESTED_ACCOUNT_TYPES.has(account.accountType)) {
      investedAssetsCents += balance;
    }

    if (DEBT_ACCOUNT_TYPES.has(account.accountType) && balance < 0) {
      debtCents += Math.abs(balance);
    }
  }

  const monthTransactions = transactions.filter((transaction) => transaction.bookedAt.startsWith(month));
  const monthInflowCents = sumTransactions(monthTransactions, "inflow");
  const monthOutflowCents = sumTransactions(monthTransactions, "outflow");

  return {
    netWorthCents: [...balances.values()].reduce((total, balance) => total + balance, 0),
    liquidAssetsCents,
    investedAssetsCents,
    debtCents,
    monthInflowCents,
    monthOutflowCents,
    monthSavingsCents: monthInflowCents - monthOutflowCents,
  };
}

function sumTransactions(transactions: DashboardTransaction[], direction: DashboardTransaction["direction"]): number {
  return transactions
    .filter((transaction) => transaction.direction === direction)
    .reduce((total, transaction) => total + transaction.amountCents, 0);
}
