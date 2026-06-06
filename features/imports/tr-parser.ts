import { parse } from 'csv-parse/sync';

export type TRTransaction = {
  date: string;
  rawIdentifier: string; // ISIN or Symbol
  name: string;
  type: 'ACHAT' | 'VENTE' | 'DIVIDENDE';
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
  feesCents: number;
  currency: string;
  fingerprint: string;
  raw: Record<string, string>;
};

export type TRParseResult = {
  rows: TRTransaction[];
  skippedRows: number;
  unknownIdentifiers: string[];
};

export function parseTrCsv(csv: string): TRParseResult {
  const delimiter = detectDelimiter(csv);
  const records = parse(csv, {
    bom: true,
    columns: (headerList: string[]) => {
      // Normalize columns to lowercase and trim
      return headerList.map((h) => h.trim().toLowerCase());
    },
    delimiter,
    relax_column_count: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];

  if (records.length === 0) {
    return { rows: [], skippedRows: 0, unknownIdentifiers: [] };
  }

  const rows: TRTransaction[] = [];
  let skippedRows = 0;

  for (const record of records) {
    const normalized = normalizeTrRecord(record);
    if (!normalized) {
      skippedRows += 1;
      continue;
    }
    rows.push(normalized);
  }

  const unknownIdentifiers = [...new Set(rows.map((row) => row.rawIdentifier))];

  return {
    rows,
    skippedRows,
    unknownIdentifiers,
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

function normalizeTrRecord(record: Record<string, string>): TRTransaction | null {
  // 1. Identify columns flexibly
  const dateKey = findKey(record, ['date', 'datetime', 'horodatage']);
  const idKey = findKey(record, ['isin', 'symbol', 'ticker', 'actif', 'instrument']);
  const nameKey = findKey(record, ['name', 'libellé', 'description', 'nom']);
  const typeKey = findKey(record, ['type', 'transaction type', 'transaction', 'opération']);
  const qtyKey = findKey(record, ['shares', 'quantity', 'quantité', 'nombre', 'units']);
  const priceKey = findKey(record, ['price', 'unit price', 'prix', 'cours']);
  const amountKey = findKey(record, ['amount', 'total', 'value', 'valeur', 'montant']);
  const feesKey = findKey(record, ['fees', 'frais', 'commission']);
  const ccyKey = findKey(record, ['currency', 'devise']);

  if (!dateKey || !idKey || !typeKey) {
    return null; // Missing crucial identifier info
  }

  const date = parseDate(record[dateKey]);
  const rawIdentifier = cleanText(record[idKey]).toUpperCase();
  const name = nameKey ? cleanText(record[nameKey]) || rawIdentifier : rawIdentifier;
  const rawType = cleanText(record[typeKey]).toLowerCase();

  if (!date || !rawIdentifier) {
    return null;
  }

  // Map transaction type
  let type: 'ACHAT' | 'VENTE' | 'DIVIDENDE';
  if (
    rawType.includes('buy') ||
    rawType.includes('achat') ||
    rawType.includes('order') ||
    rawType.includes('achat (fraction)')
  ) {
    type = 'ACHAT';
  } else if (
    rawType.includes('sell') ||
    rawType.includes('vente') ||
    rawType.includes('vente (fraction)')
  ) {
    type = 'VENTE';
  } else if (rawType.includes('div') || rawType.includes('payout')) {
    type = 'DIVIDENDE';
  } else {
    return null; // Skip non-portfolio transactions like deposit, interest, withdrawal
  }

  // Parse numbers
  const currency = ccyKey ? cleanText(record[ccyKey]).toUpperCase() : 'EUR';

  // Dividends may not have quantity or unit price, but they have amount
  let quantity = qtyKey ? parseNumber(record[qtyKey]) : 0;
  let unitPriceCents = priceKey ? parseAmountCents(record[priceKey]) : 0;
  let amountCents = amountKey ? parseAmountCents(record[amountKey]) : 0;
  const feesCents = feesKey ? parseAmountCents(record[feesKey]) : 0;

  if (type === 'DIVIDENDE') {
    if (amountCents === 0) return null;
    if (quantity === 0) quantity = 1;
    if (unitPriceCents === 0) unitPriceCents = amountCents;
  } else {
    // Buy/Sell must have positive quantity and unit price
    if (quantity <= 0) return null;
    if (unitPriceCents <= 0 && amountCents > 0) {
      unitPriceCents = Math.round(amountCents / quantity);
    }
    if (amountCents <= 0 && unitPriceCents > 0) {
      amountCents = Math.round(quantity * unitPriceCents);
    }
    if (amountCents <= 0) return null;
  }

  return {
    date,
    rawIdentifier,
    name,
    type,
    quantity,
    unitPriceCents,
    amountCents,
    feesCents,
    currency,
    fingerprint: [date, type, rawIdentifier, quantity, amountCents].join('|'),
    raw: record,
  };
}

function findKey(record: Record<string, string>, synonyms: string[]): string | undefined {
  const keys = Object.keys(record);
  return keys.find((key) => synonyms.includes(key.toLowerCase().trim()));
}

function parseDate(value: string | undefined): string | null {
  const text = cleanText(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return text;
  }
  // Try YYYY-MM-DD HH:MM:SS format
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    return text.slice(0, 10);
  }
  const frenchDate = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(text);
  if (frenchDate) {
    return `${frenchDate[3]}-${frenchDate[2]}-${frenchDate[1]}`;
  }
  return null;
}

function parseNumber(value: string | undefined): number {
  if (!value) return 0;
  const normalized = cleanText(value).replace(/\s/g, '').replace(',', '.');
  const num = Number(normalized);
  return Number.isNaN(num) ? 0 : num;
}

function parseAmountCents(value: string | undefined): number {
  const num = parseNumber(value);
  return Math.round(num * 100);
}

function cleanText(value: string | undefined): string {
  return String(value ?? '').trim();
}
