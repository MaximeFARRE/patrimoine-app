import { LINXEA_FUND_EURO_SYMBOL, type LinxeaOperationType } from './linxea-import-types';
import type { PdfTextLine } from './linxea-pdf-text';

const frenchMonths: Record<string, string> = {
  janvier: '01',
  fevrier: '02',
  février: '02',
  mars: '03',
  avril: '04',
  mai: '05',
  juin: '06',
  juillet: '07',
  aout: '08',
  août: '08',
  septembre: '09',
  octobre: '10',
  novembre: '11',
  decembre: '12',
  décembre: '12',
};

export function parseFrenchMoney(value: string): number {
  return Math.round(parseFrenchNumber(value) * 100);
}

export function parseFrenchNumber(value: string): number {
  const numericValue = value.match(/-?\d[\d\s\u00a0\u202f]*(?:,\d+)?/)?.[0] ?? value;
  const normalized = numericValue
    .replace(/[€%]/g, '')
    .replace(/[\s\u00a0\u202f]/g, '')
    .replace(',', '.')
    .trim();
  const parsed = Number(normalized);

  if (!Number.isFinite(parsed)) {
    throw new Error(`Nombre Linxea invalide : ${value}`);
  }

  return parsed;
}

export function parseFrenchDate(value: string): string {
  const numeric = value.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (numeric) {
    return `${numeric[3]}-${numeric[2]}-${numeric[1]}`;
  }

  const textual = value
    .toLowerCase()
    .normalize('NFC')
    .match(/(\d{1,2})\s+([a-zéûôîàèùç]+)\s+(\d{4})/u);
  if (!textual || !frenchMonths[textual[2]]) {
    throw new Error(`Date Linxea invalide : ${value}`);
  }

  return `${textual[3]}-${frenchMonths[textual[2]]}-${textual[1].padStart(2, '0')}`;
}

export function getCellText(line: PdfTextLine, minX: number, maxX = Number.POSITIVE_INFINITY) {
  return line.cells
    .filter((cell) => cell.x >= minX && cell.x < maxX)
    .map((cell) => cell.text)
    .join(' ')
    .trim();
}

export function parseSupport(value: string): { name: string; symbol: string } {
  if (value.includes('Fonds Euro Nouvelle Génération')) {
    return { name: 'Fonds Euro Nouvelle Génération', symbol: LINXEA_FUND_EURO_SYMBOL };
  }

  const match = value.match(/^(.*?)\s+\(((?:[A-Z]{2}[A-Z0-9]{10})|(?:SCPI\d+))\)$/);
  if (!match) {
    throw new Error(`Identifiant du support Linxea introuvable : ${value}`);
  }

  return { name: match[1].trim(), symbol: match[2] };
}

export function classifyOperation(label: string): LinxeaOperationType {
  const normalized = label.toLowerCase();
  if (normalized.startsWith('versement')) {
    return 'CONTRIBUTION';
  }
  if (normalized.includes('frais de gestion')) {
    return 'MANAGEMENT_FEE';
  }
  if (normalized.includes('distribution de revenus')) {
    return 'SCPI_INCOME';
  }
  if (normalized.includes('arbitrage')) {
    return 'ARBITRATION';
  }

  throw new Error(`Type d'opération Linxea non pris en charge : ${label}`);
}
