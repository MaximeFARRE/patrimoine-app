import { describe, expect, it } from 'vitest';

import { parseBankinCsv, parseBankinJson } from './bankin-parser';

describe('parseBankinCsv', () => {
  it('normalizes Bankin transactions', () => {
    const result =
      parseBankinCsv(`Date,Amount,Description,Account Name,Category Name,Parent Category Name
2026-02-02,"5200.00",Salaire,Compte courant,Salaires,Entrées d'argent
2026-02-03,"-68,40",Supermarche,Compte courant,Supermarché / Épicerie,Alimentation et restau.
`);

    expect(result.skippedRows).toBe(0);
    expect(result.accounts).toMatchObject([{ accountName: 'Compte courant' }]);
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

  it('normalizes the JSON export with source ids and modern category labels', () => {
    const result = parseBankinJson(
      JSON.stringify({
        source: 'bankin',
        metadata: { fromDate: '2026-01-01', toDate: '2026-01-05' },
        accounts: [
          {
            source: 'bankin',
            sourceAccountId: 'acc-1',
            accountName: 'Compte courant',
            accountType: 'checking',
            balance: 1000,
            currency: 'EUR',
          },
        ],
        categories: [
          {
            source: 'bankin',
            sourceCategoryId: 'cat-food',
            name: 'Supermarché / Epicerie',
            parentName: 'Alimentation & Restau.',
          },
          {
            source: 'bankin',
            sourceCategoryId: 'cat-loan',
            name: 'Remboursement emprunt',
            parentName: 'Banque',
          },
        ],
        transactions: [
          {
            source: 'bankin',
            sourceTransactionId: 'tx-1',
            sourceAccountId: 'acc-1',
            sourceCategoryId: 'cat-food',
            transactionHash: 'hash-1',
            date: '2026-01-02',
            amount: -42.5,
            currency: 'EUR',
            labelClean: 'supermarche',
          },
          {
            source: 'bankin',
            sourceTransactionId: 'tx-2',
            sourceAccountId: 'acc-1',
            sourceCategoryId: 'cat-loan',
            transactionHash: 'hash-2',
            date: '2026-01-05',
            amount: -300,
            currency: 'EUR',
            labelClean: 'pret etudiant',
          },
        ],
      })
    );

    expect(result.format).toBe('json');
    expect(result.fromDate).toBe('2026-01-01');
    expect(result.accounts).toMatchObject([{ sourceAccountId: 'acc-1' }]);
    expect(result.rows).toMatchObject([
      {
        sourceTransactionId: 'tx-1',
        sourceAccountId: 'acc-1',
        sourceCategoryId: 'cat-food',
        finalCategory: 'Courses',
      },
      {
        sourceTransactionId: 'tx-2',
        finalCategory: 'Remboursement crédit',
        isExcludedFromCashflow: false,
      },
    ]);
  });

  it('maps version two account classifications and keeps transaction-only currencies', () => {
    const result = parseBankinJson(
      JSON.stringify({
        source: 'bankin',
        exportVersion: '2.0',
        accounts: [
          {
            sourceAccountId: 'savings-1',
            accountName: 'Plan logement',
            bankName: 'Banque test',
            accountType: 'savings',
            sourceAccountType: 'savings',
            accountKind: 'savings',
            accountSubtype: 'pel',
            balanceKind: 'cash',
            balance: 5000,
            currency: 'EUR',
            isAsset: true,
            isLiability: false,
          },
          {
            sourceAccountId: 'transaction-only',
            accountName: 'Poche devise',
            accountType: 'unknown',
            sourceAccountType: 'unknown',
            accountKind: 'unknown',
            accountSubtype: 'unknown',
            balanceKind: 'unknown',
            currency: 'EUR',
          },
        ],
        categories: [],
        transactions: [
          {
            sourceTransactionId: 'tx-usd',
            sourceAccountId: 'transaction-only',
            date: '2026-01-02',
            amount: -10,
            currency: 'USD',
            labelClean: 'conversion',
            transactionHash: 'hash-usd',
          },
        ],
        loans: [],
        positions: [],
      })
    );

    expect(result.accounts).toEqual([
      expect.objectContaining({
        sourceAccountId: 'savings-1',
        accountType: 'savings',
        accountSubtype: 'pel',
        bankName: 'Banque test',
      }),
      expect.objectContaining({
        sourceAccountId: 'transaction-only',
        accountType: null,
        currency: 'USD',
      }),
    ]);
  });
});
