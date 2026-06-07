import { describe, expect, it } from 'vitest';
import { parseTrCsv } from './tr-parser';

describe('Trade Republic CSV parser', () => {
  it('parses standard Trade Republic CSV correctly', () => {
    const csv = `Date,Type,ISIN,Name,Shares,Price,Amount,Fees,Currency
2026-06-01,Achat,US0378331005,Apple Inc.,10,150.50,1505.00,1.00,EUR
2026-06-02,Vente,US0378331005,Apple Inc.,2,160.00,320.00,1.00,EUR
2026-06-03,Dividende,US0378331005,Apple Inc.,,,25.50,,EUR
2026-06-04,Intérêts,,,,,10.00,,EUR`;

    const result = parseTrCsv(csv);

    expect(result.skippedRows).toBe(0);
    expect(result.rows).toHaveLength(4);

    const buy = result.rows[0];
    expect(buy.date).toBe('2026-06-01');
    expect(buy.rawIdentifier).toBe('US0378331005');
    expect(buy.name).toBe('Apple Inc.');
    expect(buy.type).toBe('ACHAT');
    expect(buy.quantity).toBe(10);
    expect(buy.unitPriceCents).toBe(15050);
    expect(buy.amountCents).toBe(150500);
    expect(buy.feesCents).toBe(100);
    expect(buy.accountName).toBeNull();

    const sell = result.rows[1];
    expect(sell.type).toBe('VENTE');
    expect(sell.quantity).toBe(2);
    expect(sell.unitPriceCents).toBe(16000);
    expect(sell.amountCents).toBe(32000);

    const div = result.rows[2];
    expect(div.type).toBe('DIVIDENDE');
    expect(div.amountCents).toBe(2550);
    expect(div.quantity).toBe(1);

    const interest = result.rows[3];
    expect(interest.type).toBe('INTERET');
    expect(interest.rawIdentifier).toBeNull();
    expect(interest.amountCents).toBe(1000);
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

  it('parses pytr transaction exporter CSV with signed values', () => {
    const csv = `Date;Type;Value;Note;ISIN;Shares;Fees;Taxes;ISIN2;Shares2;Account
2023-02-10T11:32:49;Buy;-55.97;Coinbase Global (A);US19260Q1076;1.0;-1.0;;;;CTO
2023-02-10T17:16:23;Buy;-14.86;Eutelsat;FR0010221234;2.0;-1.0;-0.04;;;PEA
2023-04-26T23:05:03;Dividend;0.38;LVMH Moët Hennessy;FR0000121014;0.073106;;;;PEA
2023-03-01T11:13:51;Interest;1.87;Zinsen;;;;;;`;

    const result = parseTrCsv(csv);

    expect(result.skippedRows).toBe(0);
    expect(result.skippedReasons).toEqual({});
    expect(result.rows).toHaveLength(4);

    expect(result.rows[0]).toMatchObject({
      date: '2023-02-10',
      rawIdentifier: 'US19260Q1076',
      name: 'Coinbase Global (A)',
      type: 'ACHAT',
      quantity: 1,
      unitPriceCents: 5497,
      amountCents: 5597,
      feesCents: 100,
      currency: 'EUR',
      accountName: 'Trade Republic CTO',
      autoCreatableAsset: true,
    });

    expect(result.rows[1].accountName).toBe('Trade Republic PEA');
    expect(result.rows[1].unitPriceCents).toBe(691);
    expect(result.rows[1].feesCents).toBe(104);
    expect(result.rows[2].type).toBe('DIVIDENDE');
    expect(result.rows[2].amountCents).toBe(38);
    expect(result.rows[3]).toMatchObject({
      date: '2023-03-01',
      rawIdentifier: null,
      name: 'Zinsen',
      type: 'INTERET',
      amountCents: 187,
      accountName: null,
      autoCreatableAsset: false,
    });
  });
});
