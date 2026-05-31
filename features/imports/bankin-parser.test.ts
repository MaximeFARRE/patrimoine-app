import { describe, expect, it } from 'vitest';

import { parseBankinCsv } from './bankin-parser';

describe('parseBankinCsv', () => {
  it('normalizes Bankin transactions', () => {
    const result =
      parseBankinCsv(`Date,Amount,Description,Account Name,Category Name,Parent Category Name
2026-02-02,"5200.00",Salaire,Compte courant,Salaires,Entrées d'argent
2026-02-03,"-68,40",Supermarche,Compte courant,Supermarché / Épicerie,Alimentation et restau.
`);

    expect(result.skippedRows).toBe(0);
    expect(result.accounts).toEqual(['Compte courant']);
    expect(result.categories).toEqual(['Courses', 'Salaire']);
    expect(result.rows).toMatchObject([
      {
        date: '2026-02-02',
        amountCents: 520000,
        direction: 'inflow',
        finalCategory: 'Salaire',
      },
      {
        date: '2026-02-03',
        amountCents: 6840,
        direction: 'outflow',
        finalCategory: 'Courses',
      },
    ]);
  });

  it('supports French dates and detects internal transfers', () => {
    const result =
      parseBankinCsv(`Date;Amount;Description;Account Name;Category Name;Parent Category Name
15/02/2026;1200,00;Virement interne livret;Livret;Virements internes;Entrées d'argent
`);

    expect(result.rows[0]).toMatchObject({
      date: '2026-02-15',
      amountCents: 120000,
      isInternalTransfer: true,
      finalCategory: 'Flux financiers',
    });
  });

  it('applies exact category mappings before fallback rules', () => {
    const result = parseBankinCsv(
      `Date,Amount,Description,Account Name,Category Name,Parent Category Name
2026-02-03,-68.40,Supermarche,Compte courant,Supermarché / Épicerie,Alimentation et restau.
`,
      [
        {
          sourceCategory: 'Supermarché / Épicerie',
          sourceParentCategory: 'Alimentation et restau.',
          targetCategory: 'Alimentation familiale',
        },
      ]
    );

    expect(result.categories).toEqual(['Alimentation familiale']);
    expect(result.rows[0].finalCategory).toBe('Alimentation familiale');
  });

  it('throws when required columns are missing', () => {
    expect(() => parseBankinCsv('Date,Amount\n2026-01-01,10')).toThrow(
      'Colonnes Bankin manquantes'
    );
  });
});
