import { isTransactionExcludedFromCashflow } from './cashflow';

export type AccountKind =
  | 'checking'
  | 'savings'
  | 'brokerage'
  | 'life_insurance'
  | 'loan'
  | 'real_estate'
  | 'private_equity'
  | 'business';

export type DashboardAccount = {
  id: number;
  accountType: AccountKind | string;
  openingBalanceCents: number;
  currentBalanceCents?: number;
  cashBalanceCents?: number | null;
  securitiesValuationCents?: number;
};

export type DashboardTransaction = {
  accountId: number;
  bookedAt: string;
  direction: 'inflow' | 'outflow';
  amountCents: number;
  category?: string | null;
  isExcludedFromCashflow?: boolean;
};

export type DashboardSummary = {
  netWorthCents: number;
  liquidAssetsCents: number;
  investedAssetsCents: number;
  debtCents: number;
  monthInflowCents: number;
  monthOutflowCents: number;
  monthSavingsCents: number;
  trailingTwelveMonthInflowCents: number;
  trailingTwelveMonthOutflowCents: number;
  trailingTwelveMonthSavingsCents: number;
  trailingTwelveMonthSavingsRate: number | null;
  cashflowCoverageMonths: number;
  latestTransactionDate: string | null;
  allocation: AllocationSlice[];
};

export type AllocationSlice = {
  label: 'Liquidites' | 'Investi' | 'Dette';
  valueCents: number;
  share: number;
};

type WealthAccount = {
  accountType: string;
  balanceCents: number;
  cashBalanceCents?: number | null;
  securitiesValuationCents?: number;
};

type PrivateAssetsBreakdown = {
  realEstateCents?: number;
  privateEquityCents?: number;
  companyCents?: number;
};

export type WealthBreakdown = {
  liquidAssetsCents: number;
  equityCents: number;
  realEstateCents: number;
  privateEquityCents: number;
  businessCents: number;
  cryptoCents: number;
  investedAssetsCents: number;
  debtCents: number;
  netWorthCents: number;
};

const LIQUID_ACCOUNT_TYPES = new Set(['checking', 'savings']);
const INVESTED_ACCOUNT_TYPES = new Set([
  'brokerage',
  'life_insurance',
  'real_estate',
  'private_equity',
  'business',
]);
const DEBT_ACCOUNT_TYPES = new Set(['loan']);

export function computeAccountBalances(
  accounts: ReadonlyArray<DashboardAccount>,
  transactions: ReadonlyArray<DashboardTransaction>
): Map<number, number> {
  const balances = new Map(
    accounts.map((account) => [
      account.id,
      account.currentBalanceCents ?? account.openingBalanceCents,
    ])
  );
  const accountsWithCurrentBalance = new Set(
    accounts
      .filter((account) => account.currentBalanceCents !== undefined)
      .map((account) => account.id)
  );

  for (const transaction of transactions) {
    if (accountsWithCurrentBalance.has(transaction.accountId)) continue;
    const currentBalance = balances.get(transaction.accountId) ?? 0;
    const signedAmount =
      transaction.direction === 'inflow' ? transaction.amountCents : -transaction.amountCents;
    balances.set(transaction.accountId, currentBalance + signedAmount);
  }

  return balances;
}

export function computeWealthAggregates(
  accounts: ReadonlyArray<WealthAccount>,
  privateAssetsCents: number = 0
): {
  liquidAssetsCents: number;
  investedAssetsCents: number;
  debtCents: number;
  netWorthCents: number;
} {
  const breakdown = computeWealthBreakdown(accounts, {
    realEstateCents: privateAssetsCents,
  });

  return {
    liquidAssetsCents: breakdown.liquidAssetsCents,
    investedAssetsCents: breakdown.investedAssetsCents,
    debtCents: breakdown.debtCents,
    netWorthCents: breakdown.netWorthCents,
  };
}

export function computeWealthBreakdown(
  accounts: ReadonlyArray<WealthAccount>,
  privateAssets: PrivateAssetsBreakdown = {}
): WealthBreakdown {
  let liquidAssetsCents = 0;
  let equityCents = 0;
  let realEstateCents = privateAssets.realEstateCents ?? 0;
  let privateEquityCents = privateAssets.privateEquityCents ?? 0;
  let businessCents = privateAssets.companyCents ?? 0;
  const cryptoCents = 0;
  let debtCents = 0;

  for (const account of accounts) {
    const balance = account.balanceCents;

    if (LIQUID_ACCOUNT_TYPES.has(account.accountType)) {
      liquidAssetsCents += balance;
    }

    if (INVESTED_ACCOUNT_TYPES.has(account.accountType)) {
      const hasSecurities = (account.securitiesValuationCents ?? 0) > 0;
      const cash =
        account.cashBalanceCents !== null && account.cashBalanceCents !== undefined
          ? account.cashBalanceCents
          : ['brokerage', 'life_insurance'].includes(account.accountType) && hasSecurities
            ? balance
            : 0;
      const securitiesVal = account.securitiesValuationCents ?? 0;
      liquidAssetsCents += cash;
      const investedBalanceCents = balance - cash + securitiesVal;

      if (account.accountType === 'brokerage' || account.accountType === 'life_insurance') {
        equityCents += investedBalanceCents;
      } else if (account.accountType === 'real_estate') {
        realEstateCents += investedBalanceCents;
      } else if (account.accountType === 'private_equity') {
        privateEquityCents += investedBalanceCents;
      } else if (account.accountType === 'business') {
        businessCents += investedBalanceCents;
      }
    }

    if (DEBT_ACCOUNT_TYPES.has(account.accountType) && balance < 0) {
      debtCents += Math.abs(balance);
    }
  }

  const investedAssetsCents =
    equityCents + realEstateCents + privateEquityCents + businessCents + cryptoCents;

  const netWorthCents = liquidAssetsCents + investedAssetsCents - debtCents;

  return {
    liquidAssetsCents,
    equityCents,
    realEstateCents,
    privateEquityCents,
    businessCents,
    cryptoCents,
    investedAssetsCents,
    debtCents,
    netWorthCents,
  };
}

export function computeDashboardSummary(
  accounts: ReadonlyArray<DashboardAccount>,
  transactions: ReadonlyArray<DashboardTransaction>,
  month: string,
  privateAssetsCents: number = 0
): DashboardSummary {
  const balances = computeAccountBalances(accounts, transactions);

  const mappedAccounts = accounts.map((account) => ({
    accountType: account.accountType,
    balanceCents: balances.get(account.id) ?? 0,
    cashBalanceCents: account.cashBalanceCents,
    securitiesValuationCents: account.securitiesValuationCents,
  }));

  const aggregates = computeWealthAggregates(mappedAccounts, privateAssetsCents);

  const monthTransactions = transactions.filter((transaction) =>
    transaction.bookedAt.startsWith(month)
  );
  const monthInflowCents = sumTransactions(monthTransactions, 'inflow');
  const monthOutflowCents = sumTransactions(monthTransactions, 'outflow');
  const trailingTransactions = filterTrailingTwelveMonths(transactions, month);
  const trailingTwelveMonthInflowCents = sumTransactions(trailingTransactions, 'inflow');
  const trailingTwelveMonthOutflowCents = sumTransactions(trailingTransactions, 'outflow');
  const trailingTwelveMonthSavingsCents =
    trailingTwelveMonthInflowCents - trailingTwelveMonthOutflowCents;
  const allocation = computeAllocation(
    aggregates.liquidAssetsCents,
    aggregates.investedAssetsCents,
    aggregates.debtCents
  );

  return {
    netWorthCents: aggregates.netWorthCents,
    liquidAssetsCents: aggregates.liquidAssetsCents,
    investedAssetsCents: aggregates.investedAssetsCents,
    debtCents: aggregates.debtCents,
    monthInflowCents,
    monthOutflowCents,
    monthSavingsCents: monthInflowCents - monthOutflowCents,
    trailingTwelveMonthInflowCents,
    trailingTwelveMonthOutflowCents,
    trailingTwelveMonthSavingsCents,
    trailingTwelveMonthSavingsRate:
      trailingTwelveMonthInflowCents > 0
        ? trailingTwelveMonthSavingsCents / trailingTwelveMonthInflowCents
        : null,
    cashflowCoverageMonths: countCoveredMonths(trailingTransactions),
    latestTransactionDate: getLatestTransactionDate(transactions),
    allocation,
  };
}

function sumTransactions(
  transactions: ReadonlyArray<DashboardTransaction>,
  direction: DashboardTransaction['direction']
): number {
  return transactions
    .filter(
      (transaction) =>
        transaction.direction === direction && !isTransactionExcludedFromCashflow(transaction)
    )
    .reduce((total, transaction) => total + transaction.amountCents, 0);
}

function filterTrailingTwelveMonths(
  transactions: ReadonlyArray<DashboardTransaction>,
  month: string
): DashboardTransaction[] {
  const monthStart = new Date(`${month}-01T00:00:00.000Z`);
  const firstMonth = new Date(monthStart);
  firstMonth.setUTCMonth(firstMonth.getUTCMonth() - 11);
  const firstMonthKey = firstMonth.toISOString().slice(0, 7);

  return transactions.filter((transaction) => {
    const transactionMonth = transaction.bookedAt.slice(0, 7);
    return transactionMonth >= firstMonthKey && transactionMonth <= month;
  });
}

function countCoveredMonths(transactions: ReadonlyArray<DashboardTransaction>): number {
  const activeTransactions = transactions.filter(
    (transaction) => !isTransactionExcludedFromCashflow(transaction)
  );
  return new Set(activeTransactions.map((transaction) => transaction.bookedAt.slice(0, 7))).size;
}

function getLatestTransactionDate(
  transactions: ReadonlyArray<DashboardTransaction>
): string | null {
  if (transactions.length === 0) {
    return null;
  }

  return transactions.reduce(
    (latest, transaction) => (transaction.bookedAt > latest ? transaction.bookedAt : latest),
    transactions[0].bookedAt
  );
}

function computeAllocation(
  liquidAssetsCents: number,
  investedAssetsCents: number,
  debtCents: number
): AllocationSlice[] {
  const slices: AllocationSlice[] = [
    { label: 'Liquidites', valueCents: Math.max(liquidAssetsCents, 0), share: 0 },
    { label: 'Investi', valueCents: Math.max(investedAssetsCents, 0), share: 0 },
    { label: 'Dette', valueCents: Math.max(debtCents, 0), share: 0 },
  ];
  const total = slices.reduce((sum, slice) => sum + slice.valueCents, 0);

  if (total === 0) {
    return slices;
  }

  return slices.map((slice) => ({
    ...slice,
    share: slice.valueCents / total,
  }));
}
