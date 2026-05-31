import { parse } from 'csv-parse/sync';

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
  accountName: string;
  categoryName: string;
  parentCategoryName: string;
  finalCategory: string;
  isInternalTransfer: boolean;
  fingerprint: string;
  raw: Record<string, string>;
};

export type BankinCategoryMapping = {
  sourceCategory: string;
  sourceParentCategory: string;
  targetCategory: string;
};

export type BankinParseResult = {
  rows: BankinTransaction[];
  skippedRows: number;
  accounts: string[];
  categories: string[];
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
    return { rows: [], skippedRows: 0, accounts: [], categories: [] };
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
    accounts: [...new Set(rows.map((row) => row.accountName))].sort(),
    categories: [...new Set(rows.map((row) => row.finalCategory))].sort(),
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
  const finalCategory = resolveBankinCategory(parentCategoryName, categoryName, categoryMappings);
  const isInternalTransfer = isProbableInternalTransfer(
    parentCategoryName,
    categoryName,
    description
  );

  return {
    date,
    amountCents: absoluteAmountCents,
    direction,
    description,
    accountName,
    categoryName,
    parentCategoryName,
    finalCategory,
    isInternalTransfer,
    fingerprint: [date, direction, absoluteAmountCents, accountName, description].join('|'),
    raw: record,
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
  const explicitMapping = categoryMappings.find(
    (mapping) =>
      mapping.sourceCategory === category && mapping.sourceParentCategory === parentCategory
  );

  if (explicitMapping) {
    return explicitMapping.targetCategory;
  }

  if (['Économies', 'Emprunt', 'Virements internes'].includes(category)) {
    return 'Flux financiers';
  }

  if (parentCategory === "Entrées d'argent") {
    if (category === 'Salaires') {
      return 'Salaire';
    }

    if (['Intérêts', 'Loyers reçus'].includes(category)) {
      return 'Revenus passifs';
    }

    return 'Autres revenus';
  }

  if (parentCategory === 'Logement') {
    return category === 'Loyer' ? 'Loyer' : 'Charges logement';
  }

  if (parentCategory === 'Alimentation et restau.') {
    return category.includes('Restaurant') || category.includes('Café') ? 'Restaurants' : 'Courses';
  }

  if (parentCategory === 'Retraits, chèques et virements') {
    return 'Flux financiers';
  }

  if (parentCategory === 'Auto et transports') {
    return 'Transport';
  }

  if (parentCategory === 'Impôts et taxes') {
    return 'Impôts & charges';
  }

  return parentCategory || category || 'Non classe';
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
    text.includes('transfert')
  );
}
