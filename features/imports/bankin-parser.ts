import { parse } from 'csv-parse/sync';
import { createHash } from 'node:crypto';

import {
  resolveCategoryDetails,
  type SourceCategoryMapping,
} from '../../lib/domain/category-taxonomy';

const requiredColumns = [
  'Date',
  'Amount',
  'Description',
  'Account Name',
  'Category Name',
  'Parent Category Name',
];

export type BankinTransaction = {
  date: string;
  amountCents: number;
  direction: 'inflow' | 'outflow';
  description: string;
  labelRaw: string;
  accountName: string;
  sourceAccountId: string | null;
  sourceTransactionId: string | null;
  sourceCategoryId: string | null;
  transactionHash: string | null;
  currency: string;
  categoryName: string;
  parentCategoryName: string;
  finalCategory: string;
  sankeyGroup: string;
  isInternalTransfer: boolean;
  isInvestmentFlow: boolean;
  isExcludedFromCashflow: boolean;
  fingerprint: string;
  raw: Record<string, string>;
};

export type BankinCategoryMapping = SourceCategoryMapping;

export type BankinAccount = {
  sourceAccountId: string;
  accountName: string;
  accountType: string | null;
  accountSubtype: string | null;
  bankName: string | null;
  currency: string;
  balanceCents: number | null;
};

export type BankinParseResult = {
  rows: BankinTransaction[];
  skippedRows: number;
  accounts: BankinAccount[];
  categories: string[];
  sourceCategories: Array<{
    sourceCategoryId: string | null;
    sourceCategory: string;
    sourceParentCategory: string;
  }>;
  format: 'csv' | 'json';
  source: 'bankin';
  fromDate: string | null;
  toDate: string | null;
};

type PatrimoineBankinExport = {
  source?: string;
  exportVersion?: string;
  metadata?: {
    fromDate?: string;
    toDate?: string;
  };
  accounts?: Array<{
    sourceAccountId?: string | number | null;
    accountName?: string | null;
    bankName?: string | null;
    accountType?: string | null;
    sourceAccountType?: string | null;
    accountKind?: string | null;
    accountSubtype?: string | null;
    balanceKind?: string | null;
    isAsset?: boolean | null;
    isLiability?: boolean | null;
    balance?: number | null;
    currency?: string | null;
    source?: string | null;
  }>;
  categories?: Array<{
    sourceCategoryId?: string | number | null;
    name?: string | null;
    parentName?: string | null;
    parentSourceCategoryId?: string | number | null;
  }>;
  transactions?: Array<{
    sourceTransactionId?: string | number | null;
    transactionHash?: string | null;
    sourceAccountId?: string | number | null;
    accountName?: string | null;
    sourceCategoryId?: string | number | null;
    categoryName?: string | null;
    labelClean?: string | null;
    labelRaw?: string | null;
    date?: string | null;
    amount?: number | string | null;
    currency?: string | null;
    source?: string | null;
  }>;
};

type CategoryLookup = {
  name: string;
  parentName: string;
};

export function parseBankinCsv(
  csv: string,
  categoryMappings: ReadonlyArray<BankinCategoryMapping> = []
): BankinParseResult {
  const delimiter = detectDelimiter(csv);
  const records = parse(csv, {
    bom: true,
    columns: true,
    delimiter,
    relax_column_count: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];

  if (records.length === 0) {
    return emptyResult('csv');
  }

  assertRequiredColumns(records[0]);

  const rows: BankinTransaction[] = [];
  let skippedRows = 0;

  for (const record of records) {
    const normalized = normalizeBankinRecord(record, categoryMappings);

    if (!normalized) {
      skippedRows += 1;
      continue;
    }

    rows.push(normalized);
  }

  return {
    rows,
    skippedRows,
    accounts: buildAccounts(rows),
    categories: [...new Set(rows.map((row) => row.finalCategory))].sort(),
    sourceCategories: buildSourceCategories(rows),
    format: 'csv',
    source: 'bankin',
    fromDate: getBoundaryDate(rows, 'first'),
    toDate: getBoundaryDate(rows, 'last'),
  };
}

export function parseBankinFile(
  content: string,
  categoryMappings: ReadonlyArray<BankinCategoryMapping> = []
): BankinParseResult {
  const trimmed = content.trimStart();

  if (trimmed.startsWith('{')) {
    return parseBankinJson(content, categoryMappings);
  }

  return parseBankinCsv(content, categoryMappings);
}

export function parseBankinJson(
  content: string,
  categoryMappings: ReadonlyArray<BankinCategoryMapping> = []
): BankinParseResult {
  const data = JSON.parse(content) as PatrimoineBankinExport;

  if (data.source !== 'bankin' || !Array.isArray(data.transactions)) {
    throw new Error('Export Bankin JSON invalide.');
  }

  const categoriesById = buildCategoryLookup(data.categories ?? []);
  const accounts = (data.accounts ?? [])
    .map((account): BankinAccount | null => {
      const sourceAccountId = cleanText(String(account.sourceAccountId ?? ''));
      const accountName = cleanText(account.accountName ?? '');

      if (!sourceAccountId && !accountName) {
        return null;
      }

      return {
        sourceAccountId: sourceAccountId || accountName,
        accountName: accountName || `Compte Bankin ${sourceAccountId}`,
        accountType: resolveLocalAccountType(account.accountKind, account.accountType),
        accountSubtype: cleanText(account.accountSubtype ?? '') || null,
        bankName: cleanText(account.bankName ?? '') || null,
        currency: cleanText(account.currency ?? '') || 'EUR',
        balanceCents:
          account.balance === null || account.balance === undefined
            ? null
            : Math.round(Number(account.balance) * 100),
      };
    })
    .filter((account): account is BankinAccount => account !== null);
  const accountById = new Map(accounts.map((account) => [account.sourceAccountId, account]));
  const rows: BankinTransaction[] = [];
  let skippedRows = 0;

  for (const transaction of data.transactions) {
    const normalized = normalizeJsonTransaction(
      transaction,
      categoriesById,
      accountById,
      categoryMappings
    );

    if (!normalized) {
      skippedRows += 1;
      continue;
    }

    rows.push(normalized);
  }

  return {
    rows,
    skippedRows,
    accounts: mergeAccounts(accounts, rows),
    categories: [...new Set(rows.map((row) => row.finalCategory))].sort(),
    sourceCategories: buildSourceCategories(rows),
    format: 'json',
    source: 'bankin',
    fromDate: cleanText(data.metadata?.fromDate) || getBoundaryDate(rows, 'first'),
    toDate: cleanText(data.metadata?.toDate) || getBoundaryDate(rows, 'last'),
  };
}

function detectDelimiter(csv: string): ',' | ';' | '\t' {
  const header = csv.split(/\r?\n/, 1)[0] ?? '';
  const candidates = [',', ';', '\t'] as const;

  return candidates.reduce(
    (best, delimiter) =>
      header.split(delimiter).length > header.split(best).length ? delimiter : best,
    ','
  );
}

function assertRequiredColumns(record: Record<string, string>): void {
  const columns = Object.keys(record);
  const missingColumns = requiredColumns.filter((column) => !columns.includes(column));

  if (missingColumns.length > 0) {
    throw new Error(`Colonnes Bankin manquantes: ${missingColumns.join(', ')}`);
  }
}

function normalizeBankinRecord(
  record: Record<string, string>,
  categoryMappings: ReadonlyArray<BankinCategoryMapping>
): BankinTransaction | null {
  const date = parseDate(record.Date);
  const amountCents = parseAmountCents(record.Amount);

  if (!date || amountCents === null || amountCents === 0) {
    return null;
  }

  const description = cleanText(record.Description);
  const accountName = cleanText(record['Account Name']) || 'Compte Bankin';
  const categoryName = cleanText(record['Category Name']);
  const parentCategoryName = cleanText(record['Parent Category Name']);
  const direction = amountCents > 0 ? 'inflow' : 'outflow';
  const absoluteAmountCents = Math.abs(amountCents);
  const categoryDetails = resolveCategoryDetails(
    parentCategoryName,
    categoryName,
    categoryMappings
  );
  const isInternalTransfer = isProbableInternalTransfer(
    parentCategoryName,
    categoryName,
    description
  );
  const isInvestmentFlow = isProbableInvestmentFlow(parentCategoryName, categoryName, description);

  return {
    date,
    amountCents: absoluteAmountCents,
    direction,
    description,
    labelRaw: description,
    accountName,
    sourceAccountId: null,
    sourceTransactionId: null,
    sourceCategoryId: null,
    transactionHash: null,
    currency: 'EUR',
    categoryName,
    parentCategoryName,
    finalCategory: categoryDetails.category,
    sankeyGroup: categoryDetails.sankeyGroup,
    isInternalTransfer,
    isInvestmentFlow,
    isExcludedFromCashflow:
      categoryDetails.excludeFromCashflow || isInternalTransfer || isInvestmentFlow,
    fingerprint: buildFingerprint(date, direction, absoluteAmountCents, accountName, description),
    raw: record,
  };
}

function normalizeJsonTransaction(
  transaction: NonNullable<PatrimoineBankinExport['transactions']>[number],
  categoriesById: Map<string, CategoryLookup>,
  accountById: Map<string, BankinAccount>,
  categoryMappings: ReadonlyArray<BankinCategoryMapping>
): BankinTransaction | null {
  const date = parseDate(cleanText(transaction.date ?? ''));
  const amountCents = parseAmountCents(String(transaction.amount ?? ''));

  if (!date || amountCents === null || amountCents === 0) {
    return null;
  }

  const sourceAccountId = cleanText(String(transaction.sourceAccountId ?? ''));
  const sourceCategoryId = cleanText(String(transaction.sourceCategoryId ?? ''));
  const account = sourceAccountId ? accountById.get(sourceAccountId) : undefined;
  const accountName =
    cleanText(transaction.accountName ?? '') ||
    account?.accountName ||
    (sourceAccountId ? `Compte Bankin ${sourceAccountId}` : 'Compte Bankin');
  const lookup = sourceCategoryId ? categoriesById.get(sourceCategoryId) : undefined;
  const categoryName = cleanText(transaction.categoryName ?? '') || lookup?.name || '';
  const parentCategoryName = lookup?.parentName ?? '';
  const description =
    cleanText(transaction.labelClean ?? '') ||
    cleanText(transaction.labelRaw ?? '') ||
    categoryName ||
    'Transaction Bankin';
  const labelRaw = cleanText(transaction.labelRaw ?? '') || description;
  const direction = amountCents > 0 ? 'inflow' : 'outflow';
  const absoluteAmountCents = Math.abs(amountCents);
  const categoryDetails = resolveCategoryDetails(
    parentCategoryName,
    categoryName,
    categoryMappings,
    sourceCategoryId
  );
  const isInternalTransfer = isProbableInternalTransfer(
    parentCategoryName,
    categoryName,
    description
  );
  const isInvestmentFlow = isProbableInvestmentFlow(parentCategoryName, categoryName, description);

  return {
    date,
    amountCents: absoluteAmountCents,
    direction,
    description,
    labelRaw,
    accountName,
    sourceAccountId: sourceAccountId || null,
    sourceTransactionId: cleanText(String(transaction.sourceTransactionId ?? '')) || null,
    sourceCategoryId: sourceCategoryId || null,
    transactionHash: cleanText(transaction.transactionHash ?? '') || null,
    currency: cleanText(transaction.currency ?? '') || account?.currency || 'EUR',
    categoryName,
    parentCategoryName,
    finalCategory: categoryDetails.category,
    sankeyGroup: categoryDetails.sankeyGroup,
    isInternalTransfer,
    isInvestmentFlow,
    isExcludedFromCashflow:
      categoryDetails.excludeFromCashflow || isInternalTransfer || isInvestmentFlow,
    fingerprint: buildFingerprint(date, direction, absoluteAmountCents, accountName, description),
    raw: Object.fromEntries(
      Object.entries(transaction).map(([key, value]) => [key, String(value ?? '')])
    ),
  };
}

function parseDate(value: string | undefined): string | null {
  const text = cleanText(value);

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return text;
  }

  const frenchDate = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);

  if (frenchDate) {
    return `${frenchDate[3]}-${frenchDate[2]}-${frenchDate[1]}`;
  }

  return null;
}

function parseAmountCents(value: string | undefined): number | null {
  const normalized = cleanText(value).replace(/\s/g, '').replace(',', '.');
  const amount = Number(normalized);

  if (!Number.isFinite(amount)) {
    return null;
  }

  return Math.round(amount * 100);
}

function cleanText(value: string | undefined): string {
  return String(value ?? '').trim();
}

export function resolveBankinCategory(
  parentCategory: string,
  category: string,
  categoryMappings: ReadonlyArray<BankinCategoryMapping>
): string {
  return resolveCategoryDetails(parentCategory, category, categoryMappings).category;
}

function isProbableInternalTransfer(
  parentCategory: string,
  category: string,
  description: string
): boolean {
  const text = `${parentCategory} ${category} ${description}`.toLowerCase();
  return (
    text.includes('virement interne') ||
    text.includes('virements internes') ||
    text.includes('transfert') ||
    text.includes('payment from') ||
    text.includes('virement vers')
  );
}

function isProbableInvestmentFlow(
  parentCategory: string,
  category: string,
  description: string
): boolean {
  const text = `${parentCategory} ${category} ${description}`.toLowerCase();
  return (
    text.includes('epargne') ||
    text.includes('épargne') ||
    text.includes('placement') ||
    text.includes('assurance-vie') ||
    text.includes('spirica') ||
    text.includes('fonds') ||
    text.includes('investissement')
  );
}

function buildCategoryLookup(
  categories: NonNullable<PatrimoineBankinExport['categories']>
): Map<string, CategoryLookup> {
  return new Map(
    categories.map((category) => [
      cleanText(String(category.sourceCategoryId ?? '')),
      {
        name: cleanText(category.name ?? ''),
        parentName: cleanText(category.parentName ?? ''),
      },
    ])
  );
}

function buildAccounts(rows: BankinTransaction[]): BankinAccount[] {
  return mergeAccounts([], rows);
}

function mergeAccounts(accounts: BankinAccount[], rows: BankinTransaction[]): BankinAccount[] {
  const byId = new Map(accounts.map((account) => [account.sourceAccountId, account]));

  for (const row of rows) {
    const sourceAccountId = row.sourceAccountId ?? row.accountName;
    if (byId.has(sourceAccountId)) {
      continue;
    }

    byId.set(sourceAccountId, {
      sourceAccountId,
      accountName: row.accountName,
      accountType: null,
      accountSubtype: null,
      bankName: null,
      currency: row.currency,
      balanceCents: null,
    });
  }

  for (const row of rows) {
    const sourceAccountId = row.sourceAccountId ?? row.accountName;
    const account = byId.get(sourceAccountId);
    if (account && account.accountType === null && account.balanceCents === null) {
      account.currency = row.currency;
    }
  }

  return [...byId.values()].sort((a, b) => a.accountName.localeCompare(b.accountName));
}

function resolveLocalAccountType(
  accountKind: string | null | undefined,
  legacyType: string | null | undefined
): string | null {
  const sourceType = cleanText(accountKind ?? '') || cleanText(legacyType ?? '');

  switch (sourceType) {
    case 'checking':
      return 'checking';
    case 'savings':
      return 'savings';
    case 'investment':
      return 'brokerage';
    case 'loan':
      return 'loan';
    case 'card':
      return 'checking';
    default:
      return null;
  }
}

function buildSourceCategories(rows: BankinTransaction[]): BankinParseResult['sourceCategories'] {
  const categories = new Map<string, BankinParseResult['sourceCategories'][number]>();

  for (const row of rows) {
    const key = `${row.sourceCategoryId ?? ''}\u0000${row.parentCategoryName}\u0000${row.categoryName}`;
    categories.set(key, {
      sourceCategoryId: row.sourceCategoryId,
      sourceCategory: row.categoryName,
      sourceParentCategory: row.parentCategoryName,
    });
  }

  return [...categories.values()].sort((a, b) => {
    const parentCompare = a.sourceParentCategory.localeCompare(b.sourceParentCategory);
    return parentCompare === 0 ? a.sourceCategory.localeCompare(b.sourceCategory) : parentCompare;
  });
}

function getBoundaryDate(rows: BankinTransaction[], boundary: 'first' | 'last'): string | null {
  const dates = rows.map((row) => row.date).sort();
  return boundary === 'first' ? (dates[0] ?? null) : (dates.at(-1) ?? null);
}

function emptyResult(format: 'csv' | 'json'): BankinParseResult {
  return {
    rows: [],
    skippedRows: 0,
    accounts: [],
    categories: [],
    sourceCategories: [],
    format,
    source: 'bankin',
    fromDate: null,
    toDate: null,
  };
}

function buildFingerprint(
  date: string,
  direction: string,
  amountCents: number,
  accountName: string,
  description: string
): string {
  return createHash('sha256')
    .update([date, direction, amountCents, accountName, description].join('|'))
    .digest('hex');
}
