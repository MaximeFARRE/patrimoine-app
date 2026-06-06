import { describe, expect, it } from 'vitest';
import { parseTrCsv } from './tr-parser';

describe('Trade Republic CSV parser', () => {
  it('parses standard Trade Republic CSV correctly', () => {
    const csv = `Date,Type,ISIN,Name,Shares,Price,Amount,Fees,Currency
2026-06-01,Achat,US0378331005,Apple Inc.,10,150.50,1505.00,1.00,EUR
2026-06-02,Vente,US0378331005,Apple Inc.,2,160.00,320.00,1.00,EUR
2026-06-03,Dividende,US0378331005,Apple Inc.,,,25.50,,EUR
2026-06-04,Intérêts,,,10.00,,,EUR`;

    const result = parseTrCsv(csv);

    expect(result.skippedRows).toBe(1); // Non-portfolio transaction (Intérêts) skipped
    expect(result.rows).toHaveLength(3);

    const buy = result.rows[0];
    expect(buy.date).toBe('2026-06-01');
    expect(buy.rawIdentifier).toBe('US0378331005');
    expect(buy.name).toBe('Apple Inc.');
    expect(buy.type).toBe('ACHAT');
    expect(buy.quantity).toBe(10);
    expect(buy.unitPriceCents).toBe(15050);
    expect(buy.amountCents).toBe(150500);
    expect(buy.feesCents).toBe(100);

    const sell = result.rows[1];
    expect(sell.type).toBe('VENTE');
    expect(sell.quantity).toBe(2);
    expect(sell.unitPriceCents).toBe(16000);
    expect(sell.amountCents).toBe(32000);

    const div = result.rows[2];
    expect(div.type).toBe('DIVIDENDE');
    expect(div.amountCents).toBe(2550);
    expect(div.quantity).toBe(1);
  });

  it('handles french formatting and semicolons delimiter', () => {
    const csv = `Date;Opération;Instrument;Nom;Quantité;Cours;Valeur;Frais;Devise
01/06/2026;Achat (fraction);AAPL;Apple;0,5;150,50;75,25;1,00;EUR`;

    const result = parseTrCsv(csv);
    expect(result.rows).toHaveLength(1);
    const row = result.rows[0];
    expect(row.date).toBe('2026-06-01');
    expect(row.rawIdentifier).toBe('AAPL');
    expect(row.quantity).toBe(0.5);
    expect(row.unitPriceCents).toBe(15050);
    expect(row.amountCents).toBe(7525);
    expect(row.feesCents).toBe(100);
  });
});
