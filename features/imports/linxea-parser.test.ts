import { describe, expect, it } from 'vitest';

import { parseLinxeaOperations } from './linxea-operations-parser';
import {
  parseFrenchDate,
  parseFrenchMoney,
  parseFrenchNumber,
  parseSupport,
} from './linxea-parser-helpers';
import type { PdfTextLine } from './linxea-pdf-text';

describe('Linxea PDF parser', () => {
  it('parses French amounts, dates and support identifiers', () => {
    expect(parseFrenchMoney('Montant brut : -17 028,35 €')).toBe(-1_702_835);
    expect(parseFrenchNumber('-0,02640')).toBe(-0.0264);
    expect(parseFrenchDate('Date de valeur : 22/04/2026')).toBe('2026-04-22');
    expect(parseFrenchDate('23 mars 2026')).toBe('2026-03-23');
    expect(parseSupport('SCPI Test (SCPI00000001)')).toEqual({
      name: 'SCPI Test',
      symbol: 'SCPI00000001',
    });
  });

  it('uses the event date when a support price date predates the contract', () => {
    const operations = parseLinxeaOperations(
      [
        [
          line(10, [
            [2, 'Versement libre complémentaire'],
            [16, 'Date de valeur : 12/05/2026'],
            [30, 'Montant brut : 2 500,00 €'],
          ]),
          line(12, [
            [2, 'SCPI Test (SCPI00000001)'],
            [18, '2 500,00 €'],
            [23, '204,00 €'],
            [28, '12,25490'],
            [33, '01/01/2026'],
          ]),
        ],
      ],
      '2026-03-23'
    );

    expect(operations[0]).toMatchObject({
      type: 'CONTRIBUTION',
      date: '2026-05-12',
      grossAmountCents: 250_000,
      legs: [
        {
          amountCents: 250_000,
          quantity: 12.2549,
          priceDate: '2026-01-01',
          transactionDate: '2026-05-12',
        },
      ],
    });
  });
});

function line(y: number, values: Array<[number, string]>): PdfTextLine {
  const cells = values.map(([x, text]) => ({ x, text }));
  return { y, cells, text: cells.map((cell) => cell.text).join(' ') };
}
