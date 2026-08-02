import type { LinxeaDocument, LinxeaSupportPosition } from './linxea-import-types';
import { parseLinxeaOperations } from './linxea-operations-parser';
import {
  getCellText,
  parseFrenchDate,
  parseFrenchMoney,
  parseFrenchNumber,
  parseSupport,
} from './linxea-parser-helpers';
import { extractPdfTextLines, type PdfTextLine } from './linxea-pdf-text';

export async function parseLinxeaPdf(buffer: Buffer): Promise<LinxeaDocument> {
  if (!buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
    throw new Error('Le fichier sélectionné n’est pas un PDF valide.');
  }

  const pages = await extractPdfTextLines(buffer);
  if (pages.length < 2) {
    throw new Error('Le relevé Linxea est incomplet.');
  }

  const allText = pages
    .flat()
    .map((line) => line.text.replace(/\u00a0/g, ' '))
    .join('\n');
  if (!allText.includes('LINXEA Spirit') || !allText.includes('DÉTAIL DES OPÉRATIONS')) {
    throw new Error('Ce PDF ne ressemble pas à un relevé de situation Linxea Spirit.');
  }

  const contractName = capture(allText, /Votre contrat\s+(.+)/, 'nom du contrat');
  const contractNumber = capture(
    allText,
    /Votre numéro de contrat\s*:\s*(\d+)/,
    'numéro de contrat'
  );
  const effectiveDate = parseFrenchDate(
    capture(allText, /Date d'effet\s*:\s*([^\n]+)/, "date d'effet")
  );
  const statementDate = parseFrenchDate(
    capture(allText, /Relevé de Situation arrêté au\s+(\d{2}\/\d{2}\/\d{4})/, 'date du relevé')
  );
  const positions = parsePositions(pages[0]);
  const totalValueCents = parseTotalValue(pages[0]);
  const operations = parseLinxeaOperations(pages.slice(1), effectiveDate);

  const positionsTotal = positions.reduce((sum, position) => sum + position.valuationCents, 0);
  if (positionsTotal !== totalValueCents) {
    throw new Error('La valorisation des supports ne correspond pas au total du relevé Linxea.');
  }

  return {
    contractName,
    contractNumber,
    effectiveDate,
    statementDate,
    totalValueCents,
    positions,
    operations,
  };
}

function parsePositions(lines: PdfTextLine[]): LinxeaSupportPosition[] {
  return lines
    .filter(
      (line) =>
        line.y >= 29 &&
        line.y < 34 &&
        getCellText(line, 0, 15).length > 0 &&
        getCellText(line, 29, 33).includes('€')
    )
    .map((line) => {
      const support = parseSupport(getCellText(line, 0, 15));
      const priceText = getCellText(line, 15, 19.8);
      const quantityText = getCellText(line, 22, 27);
      const valuationCents = parseFrenchMoney(getCellText(line, 27, 33));

      return {
        name: support.name,
        symbol: support.symbol,
        unitPriceCents: priceText ? parseFrenchMoney(priceText) : 100,
        priceDate: parseFrenchDate(getCellText(line, 19.8, 22)),
        quantity: quantityText ? parseFrenchNumber(quantityText) : valuationCents / 100,
        valuationCents,
        allocationPercent: parseFrenchNumber(getCellText(line, 33)) / 100,
      };
    });
}

function parseTotalValue(lines: PdfTextLine[]): number {
  const total = lines.find((line) => line.text.includes('Montant de la valeur atteinte au'));
  if (!total) {
    throw new Error('Valorisation totale Linxea introuvable.');
  }
  return parseFrenchMoney(getCellText(total, 27));
}

function capture(value: string, pattern: RegExp, label: string): string {
  const match = value.match(pattern);
  if (!match) {
    throw new Error(`Champ Linxea introuvable : ${label}.`);
  }
  return match[1].trim();
}
