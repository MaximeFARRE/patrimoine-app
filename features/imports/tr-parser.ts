import { parse } from 'csv-parse/sync';

export type TRTransaction = {
  date: string;
  rawIdentifier: string | null; // ISIN, Symbol, or null for cash movements
  name: string;
  type: 'ACHAT' | 'VENTE' | 'DIVIDENDE' | 'CASH_IN' | 'CASH_OUT' | 'INTERET';
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
  feesCents: number;
  currency: string;
  accountName: string | null;
  autoCreatableAsset: boolean;
  fingerprint: string;
  raw: Record<string, string>;
};

export type TRParseResult = {
  rows: TRTransaction[];
  skippedRows: number;
  skippedReasons: Record<string, number>;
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
    return { rows: [], skippedRows: 0, skippedReasons: {}, unknownIdentifiers: [] };
  }

  const rows: TRTransaction[] = [];
  const skippedReasons = new Map<string, number>();

  for (const record of records) {
    const normalized = normalizeTrRecord(record);
    if (!normalized.row) {
      const reason = normalized.reason;
      skippedReasons.set(reason, (skippedReasons.get(reason) ?? 0) + 1);
      continue;
    }
    rows.push(normalized.row);
  }

  const unknownIdentifiers = [
    ...new Set(rows.map((row) => row.rawIdentifier).filter((id): id is string => id !== null)),
  ];

  return {
    rows,
    skippedRows: [...skippedReasons.values()].reduce((sum, count) => sum + count, 0),
    skippedReasons: Object.fromEntries(skippedReasons.entries()),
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

function normalizeTrRecord(record: Record<string, string>): {
  row: TRTransaction | null;
  reason: string;
} {
  // 1. Identify columns flexibly
  const dateKey = findKey(record, ['date', 'datetime', 'horodatage']);
  const idKey = findKey(record, ['isin', 'symbol', 'ticker', 'actif', 'instrument']);
  const nameKey = findKey(record, ['name', 'note', 'libellé', 'description', 'nom']);
  const typeKey = findKey(record, ['type', 'transaction type', 'transaction', 'opération']);
  const qtyKey = findKey(record, ['shares', 'quantity', 'quantité', 'nombre', 'units']);
  const priceKey = findKey(record, ['price', 'unit price', 'prix', 'cours']);
  const amountKey = findKey(record, ['amount', 'total', 'value', 'valeur', 'montant']);
  const feesKey = findKey(record, ['fees', 'frais', 'commission']);
  const taxesKey = findKey(record, ['taxes', 'tax', 'impôts']);
  const ccyKey = findKey(record, ['currency', 'devise']);
  const accountKey = findKey(record, ['account', 'portfolio', 'compte']);

  if (!dateKey || !typeKey) {
    return { row: null, reason: 'missing_required_columns' };
  }

  const date = parseDate(record[dateKey]);
  const rawIdentifier = idKey ? cleanText(record[idKey]).toUpperCase() : '';
  const name = nameKey ? cleanText(record[nameKey]) || rawIdentifier : rawIdentifier;
  const rawType = cleanText(record[typeKey]).toLowerCase();

  if (!date) {
    return { row: null, reason: 'invalid_date' };
  }

  // Map transaction type
  let type: TRTransaction['type'];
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
  } else if (
    rawType.includes('deposit') ||
    rawType.includes('versement') ||
    rawType.includes('dépôt') ||
    rawType.includes('depot')
  ) {
    type = 'CASH_IN';
  } else if (
    rawType.includes('withdrawal') ||
    rawType.includes('removal') ||
    rawType.includes('card payment') ||
    rawType.includes('retrait') ||
    rawType.includes('paiement')
  ) {
    type = 'CASH_OUT';
  } else if (
    rawType.includes('interest') ||
    rawType.includes('zinsen') ||
    rawType.includes('int')
  ) {
    type = 'INTERET';
  } else {
    return { row: null, reason: `unsupported_type:${rawType || 'empty'}` };
  }

  if (!rawIdentifier && !isCashMovementType(type)) {
    return { row: null, reason: 'missing_identifier' };
  }

  // Parse numbers
  const currency = ccyKey ? cleanText(record[ccyKey]).toUpperCase() : 'EUR';

  // Dividends may not have quantity or unit price, but they have amount
  let quantity = qtyKey ? parseNumber(record[qtyKey]) : 0;
  let unitPriceCents = priceKey ? parseAmountCents(record[priceKey]) : 0;
  let amountCents = amountKey ? Math.abs(parseAmountCents(record[amountKey])) : 0;
  const feesCents =
    (feesKey ? Math.abs(parseAmountCents(record[feesKey])) : 0) +
    (taxesKey ? Math.abs(parseAmountCents(record[taxesKey])) : 0);

  if (isCashMovementType(type)) {
    if (amountCents === 0) return { row: null, reason: 'missing_amount' };
    quantity = 0;
    unitPriceCents = 0;
  } else if (type === 'DIVIDENDE') {
    if (amountCents === 0) return { row: null, reason: 'missing_amount' };
    if (quantity === 0) quantity = 1;
    if (unitPriceCents === 0) unitPriceCents = amountCents;
  } else {
    // Buy/Sell must have positive quantity and unit price
    if (quantity <= 0) return { row: null, reason: 'missing_quantity' };
    if (unitPriceCents <= 0 && amountCents > 0) {
      const grossAmountCents =
        type === 'ACHAT'
          ? Math.max(0, amountCents - feesCents)
          : Math.max(0, amountCents + feesCents);
      unitPriceCents = Math.round(grossAmountCents / quantity);
    }
    if (amountCents <= 0 && unitPriceCents > 0) {
      const grossAmountCents = Math.round(quantity * unitPriceCents);
      amountCents =
        type === 'ACHAT' ? grossAmountCents + feesCents : Math.max(0, grossAmountCents - feesCents);
    }
    if (amountCents <= 0) return { row: null, reason: 'missing_amount' };
  }

  return {
    row: {
      date,
      rawIdentifier: rawIdentifier || null,
      name: name || cashMovementLabel(type),
      type,
      quantity,
      unitPriceCents,
      amountCents,
      feesCents,
      currency,
      accountName: normalizeAccountName(accountKey ? record[accountKey] : null, name),
      autoCreatableAsset: rawIdentifier ? isLikelyIsin(rawIdentifier) : false,
      fingerprint: [date, type, rawIdentifier || name, quantity, amountCents].join('|'),
      raw: record,
    },
    reason: '',
  };
}

function isCashMovementType(type: TRTransaction['type']): boolean {
  return type === 'CASH_IN' || type === 'CASH_OUT' || type === 'INTERET';
}

function cashMovementLabel(type: TRTransaction['type']): string {
  if (type === 'INTERET') return 'Intérêts Trade Republic';
  return type === 'CASH_OUT' ? 'Sortie espèces Trade Republic' : 'Entrée espèces Trade Republic';
}

function normalizeAccountName(value: string | null | undefined, assetName: string): string | null {
  const text = cleanText(value ?? undefined);
  if (text.length > 0) {
    if (/pea/i.test(text)) return 'Trade Republic PEA';
    if (/brokerage|cto|titre/i.test(text)) return 'Trade Republic CTO';
    return `Trade Republic ${text}`;
  }

  return /(^|\b)pea\b/i.test(assetName) ? 'Trade Republic PEA' : null;
}

function isLikelyIsin(value: string): boolean {
  return /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(value);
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
