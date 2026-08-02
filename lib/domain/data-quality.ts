export type DataQualitySeverity = 'high' | 'medium' | 'low';

export type DataQualityIssue = {
  id: string;
  title: string;
  description: string;
  severity: DataQualitySeverity;
  scope: 'transactions' | 'accounts' | 'portfolio' | 'imports' | 'credits' | 'cashflow';
  count: number;
};

export type DataQualitySummary = {
  issues: DataQualityIssue[];
  score: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
};

export type DataQualityTransaction = {
  id: number;
  bookedAt: string;
  category: string | null;
};

export type DataQualityAccount = {
  id: number;
  name: string;
  accountType: string;
  institution: string | null;
  transactionCount: number;
  latestTransactionDate: string | null;
};

export type DataQualityAsset = {
  id: number;
  symbol: string;
  name: string;
  currency: string;
  activeQuantity: number;
  latestPriceDate: string | null;
  assetType?: string;
};

export type DataQualityFxRate = {
  baseCcy: string;
  quoteCcy: string;
  asof: string;
};

export type DataQualityImportBatch = {
  id: number;
  importedAt: string;
  status: string;
};

export type DataQualityCredit = {
  accountId: number;
};

export type DataQualityInput = {
  transactions: ReadonlyArray<DataQualityTransaction>;
  accounts: ReadonlyArray<DataQualityAccount>;
  assets: ReadonlyArray<DataQualityAsset>;
  fxRates: ReadonlyArray<DataQualityFxRate>;
  importBatches: ReadonlyArray<DataQualityImportBatch>;
  credits: ReadonlyArray<DataQualityCredit>;
  targetCurrency?: string;
  referenceDate: string;
  expectedCashflowMonths?: number;
  staleAccountDays?: number;
  staleImportDays?: number;
  stalePriceDays?: number;
};

const DEFAULT_TARGET_CURRENCY = 'EUR';
const DEFAULT_EXPECTED_CASHFLOW_MONTHS = 12;
const DEFAULT_STALE_ACCOUNT_DAYS = 60;
const DEFAULT_STALE_IMPORT_DAYS = 45;
const DEFAULT_STALE_PRICE_DAYS = 7;

export function computeDataQualitySummary(input: DataQualityInput): DataQualitySummary {
  const targetCurrency = input.targetCurrency ?? DEFAULT_TARGET_CURRENCY;
  const issues = [
    findUncategorizedTransactions(input.transactions),
    findAccountsWithoutInstitution(input.accounts),
    findStaleAccounts(
      input.accounts,
      input.referenceDate,
      input.staleAccountDays ?? DEFAULT_STALE_ACCOUNT_DAYS
    ),
    findAssetsWithoutPrices(input.assets),
    findAssetsWithStalePrices(
      input.assets,
      input.referenceDate,
      input.stalePriceDays ?? DEFAULT_STALE_PRICE_DAYS
    ),
    findAssetsWithoutFx(input.assets, input.fxRates, targetCurrency),
    findStaleImports(
      input.importBatches,
      input.referenceDate,
      input.staleImportDays ?? DEFAULT_STALE_IMPORT_DAYS
    ),
    findIncompleteCashflowMonths(
      input.transactions,
      input.referenceDate.slice(0, 7),
      input.expectedCashflowMonths ?? DEFAULT_EXPECTED_CASHFLOW_MONTHS
    ),
    findCreditsWithoutContract(input.accounts, input.credits),
  ].filter((issue): issue is DataQualityIssue => issue !== null);

  const highCount = issues.filter((issue) => issue.severity === 'high').length;
  const mediumCount = issues.filter((issue) => issue.severity === 'medium').length;
  const lowCount = issues.filter((issue) => issue.severity === 'low').length;

  return {
    issues,
    score: computeScore(issues),
    highCount,
    mediumCount,
    lowCount,
  };
}

function findUncategorizedTransactions(
  transactions: ReadonlyArray<DataQualityTransaction>
): DataQualityIssue | null {
  const count = transactions.filter((transaction) =>
    isMissingCategory(transaction.category)
  ).length;

  if (count === 0) {
    return null;
  }

  return {
    id: 'uncategorized-transactions',
    title: 'Transactions sans categorie',
    description: `${count} operation(s) doivent etre classees pour fiabiliser les flux.`,
    severity: 'high',
    scope: 'transactions',
    count,
  };
}

function findAccountsWithoutInstitution(
  accounts: ReadonlyArray<DataQualityAccount>
): DataQualityIssue | null {
  const count = accounts.filter(
    (account) => account.institution === null || account.institution.trim() === ''
  ).length;

  if (count === 0) {
    return null;
  }

  return {
    id: 'accounts-without-institution',
    title: 'Comptes sans etablissement',
    description: `${count} compte(s) n'ont pas encore d'etablissement renseigne.`,
    severity: 'low',
    scope: 'accounts',
    count,
  };
}

function findStaleAccounts(
  accounts: ReadonlyArray<DataQualityAccount>,
  referenceDate: string,
  staleAccountDays: number
): DataQualityIssue | null {
  const count = accounts.filter((account) => {
    if (account.transactionCount === 0 || account.latestTransactionDate === null) {
      return true;
    }

    return daysBetween(account.latestTransactionDate, referenceDate) > staleAccountDays;
  }).length;

  if (count === 0) {
    return null;
  }

  return {
    id: 'stale-accounts',
    title: 'Comptes sans operation recente',
    description: `${count} compte(s) n'ont pas ete mouvementes depuis plus de ${staleAccountDays} jours.`,
    severity: 'medium',
    scope: 'accounts',
    count,
  };
}

function findAssetsWithoutPrices(assets: ReadonlyArray<DataQualityAsset>): DataQualityIssue | null {
  const count = activeAssets(assets).filter((asset) => asset.latestPriceDate === null).length;

  if (count === 0) {
    return null;
  }

  return {
    id: 'assets-without-prices',
    title: 'Actifs sans prix',
    description: `${count} actif(s) en portefeuille n'ont aucun prix disponible.`,
    severity: 'high',
    scope: 'portfolio',
    count,
  };
}

function findAssetsWithStalePrices(
  assets: ReadonlyArray<DataQualityAsset>,
  referenceDate: string,
  stalePriceDays: number
): DataQualityIssue | null {
  const count = activeAssets(assets).filter((asset) => {
    if (asset.assetType && !['action', 'etf', 'crypto'].includes(asset.assetType)) {
      return false;
    }
    if (asset.latestPriceDate === null) {
      return false;
    }

    return daysBetween(asset.latestPriceDate, referenceDate) > stalePriceDays;
  }).length;

  if (count === 0) {
    return null;
  }

  return {
    id: 'stale-asset-prices',
    title: 'Prix de marche anciens',
    description: `${count} actif(s) ont un prix datant de plus de ${stalePriceDays} jours.`,
    severity: 'medium',
    scope: 'portfolio',
    count,
  };
}

function findAssetsWithoutFx(
  assets: ReadonlyArray<DataQualityAsset>,
  fxRates: ReadonlyArray<DataQualityFxRate>,
  targetCurrency: string
): DataQualityIssue | null {
  const count = activeAssets(assets).filter((asset) => {
    if (asset.currency === targetCurrency) {
      return false;
    }

    return !hasFxPair(fxRates, asset.currency, targetCurrency);
  }).length;

  if (count === 0) {
    return null;
  }

  return {
    id: 'assets-without-fx',
    title: 'Taux de change manquants',
    description: `${count} actif(s) en devise etrangere n'ont pas de taux FX vers ${targetCurrency}.`,
    severity: 'high',
    scope: 'portfolio',
    count,
  };
}

function findStaleImports(
  importBatches: ReadonlyArray<DataQualityImportBatch>,
  referenceDate: string,
  staleImportDays: number
): DataQualityIssue | null {
  const latestCommitted = importBatches
    .filter((batch) => batch.status === 'committed')
    .sort((a, b) => b.importedAt.localeCompare(a.importedAt))[0];

  if (!latestCommitted) {
    return {
      id: 'no-imports',
      title: 'Aucun import recent',
      description: "Aucun import valide n'est disponible pour controler la fraicheur des donnees.",
      severity: 'low',
      scope: 'imports',
      count: 1,
    };
  }

  if (daysBetween(latestCommitted.importedAt.slice(0, 10), referenceDate) <= staleImportDays) {
    return null;
  }

  return {
    id: 'stale-imports',
    title: 'Import ancien',
    description: `Le dernier import date de plus de ${staleImportDays} jours.`,
    severity: 'medium',
    scope: 'imports',
    count: 1,
  };
}

function findIncompleteCashflowMonths(
  transactions: ReadonlyArray<DataQualityTransaction>,
  referenceMonth: string,
  expectedMonths: number
): DataQualityIssue | null {
  const coveredMonths = new Set(
    transactions
      .map((transaction) => transaction.bookedAt.slice(0, 7))
      .filter(
        (month) =>
          month >= firstMonthInWindow(referenceMonth, expectedMonths) && month <= referenceMonth
      )
  );
  const missingMonths = Math.max(expectedMonths - coveredMonths.size, 0);

  if (missingMonths === 0) {
    return null;
  }

  return {
    id: 'incomplete-cashflow-months',
    title: 'Historique cashflow incomplet',
    description: `${missingMonths} mois sur ${expectedMonths} n'ont aucune operation dans la fenetre suivie.`,
    severity: 'medium',
    scope: 'cashflow',
    count: missingMonths,
  };
}

function findCreditsWithoutContract(
  accounts: ReadonlyArray<DataQualityAccount>,
  credits: ReadonlyArray<DataQualityCredit>
): DataQualityIssue | null {
  const creditAccountIds = new Set(credits.map((credit) => credit.accountId));
  const count = accounts.filter(
    (account) => account.accountType === 'loan' && !creditAccountIds.has(account.id)
  ).length;

  if (count === 0) {
    return null;
  }

  return {
    id: 'credits-without-contract',
    title: 'Credits sans contrat detaille',
    description: `${count} compte(s) credit n'ont pas de contrat de remboursement detaille.`,
    severity: 'medium',
    scope: 'credits',
    count,
  };
}

function isMissingCategory(category: string | null): boolean {
  return category === null || category.trim() === '' || category === 'Non classe';
}

function activeAssets(assets: ReadonlyArray<DataQualityAsset>): DataQualityAsset[] {
  return assets.filter((asset) => asset.activeQuantity > 0);
}

function hasFxPair(
  fxRates: ReadonlyArray<DataQualityFxRate>,
  base: string,
  quote: string
): boolean {
  return fxRates.some(
    (rate) =>
      (rate.baseCcy === base && rate.quoteCcy === quote) ||
      (rate.baseCcy === quote && rate.quoteCcy === base)
  );
}

function firstMonthInWindow(referenceMonth: string, expectedMonths: number): string {
  const [year, month] = referenceMonth.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - expectedMonths, 1));
  return date.toISOString().slice(0, 7);
}

function daysBetween(startDate: string, endDate: string): number {
  const start = Date.parse(`${startDate.slice(0, 10)}T00:00:00.000Z`);
  const end = Date.parse(`${endDate.slice(0, 10)}T00:00:00.000Z`);

  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return 0;
  }

  return Math.floor((end - start) / 86_400_000);
}

function computeScore(issues: ReadonlyArray<DataQualityIssue>): number {
  const penalty = issues.reduce((total, issue) => {
    if (issue.severity === 'high') {
      return total + 20;
    }

    if (issue.severity === 'medium') {
      return total + 10;
    }

    return total + 5;
  }, 0);

  return Math.max(0, 100 - penalty);
}
