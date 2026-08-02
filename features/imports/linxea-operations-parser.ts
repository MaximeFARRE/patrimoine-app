import type { LinxeaOperation, LinxeaOperationLeg } from './linxea-import-types';
import {
  classifyOperation,
  getCellText,
  parseFrenchDate,
  parseFrenchMoney,
  parseFrenchNumber,
  parseSupport,
} from './linxea-parser-helpers';
import type { PdfTextLine } from './linxea-pdf-text';

export function parseLinxeaOperations(
  pages: PdfTextLine[][],
  effectiveDate: string
): LinxeaOperation[] {
  return pages.flatMap((lines) => parsePageOperations(lines, effectiveDate));
}

function parsePageOperations(lines: PdfTextLine[], effectiveDate: string): LinxeaOperation[] {
  const headers = lines.filter(
    (line) => line.text.includes('Date de valeur :') && line.text.includes('Montant brut :')
  );

  return headers.map((header, index) => {
    const nextHeader = headers[index + 1];
    const label = getCellText(header, 0, 15).trim();
    const date = parseFrenchDate(getCellText(header, 15, 29));
    const grossAmountCents = parseFrenchMoney(getCellText(header, 29));
    const type = classifyOperation(label);
    const legs = lines
      .filter(
        (line) =>
          line.y > header.y &&
          (!nextHeader || line.y < nextHeader.y) &&
          line.y < 44 &&
          getCellText(line, 16, 22.4).includes('€')
      )
      .map((line) => parseLeg(line, date, effectiveDate));

    if (legs.length === 0) {
      throw new Error(`Aucune ligne trouvée pour l'opération Linxea « ${label} »`);
    }

    return { type, label, date, grossAmountCents, legs };
  });
}

function parseLeg(line: PdfTextLine, eventDate: string, effectiveDate: string): LinxeaOperationLeg {
  const support = parseSupport(getCellText(line, 0, 16));
  const amountCents = parseFrenchMoney(getCellText(line, 16, 22.4));
  const unitPriceText = getCellText(line, 22.4, 27.6);
  const quantityText = getCellText(line, 27.6, 32.1);
  const priceDate = parseFrenchDate(getCellText(line, 32.1));

  return {
    supportName: support.name,
    symbol: support.symbol,
    amountCents,
    unitPriceCents: unitPriceText ? parseFrenchMoney(unitPriceText) : null,
    quantity: quantityText ? parseFrenchNumber(quantityText) : null,
    priceDate,
    transactionDate: priceDate < effectiveDate ? eventDate : priceDate,
  };
}
