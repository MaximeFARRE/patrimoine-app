import type { LinxeaDocument } from './linxea-import-types';

export const linxeaTestDocument: LinxeaDocument = {
  contractName: 'LINXEA Spirit Test',
  contractNumber: 'CONTRACT-TEST',
  effectiveDate: '2026-01-01',
  statementDate: '2026-04-01',
  totalValueCents: 1_014_900,
  positions: [
    {
      name: 'Fonds Euro Nouvelle Génération',
      symbol: 'LINXEA-FONDS-EURO-NG',
      unitPriceCents: 100,
      priceDate: '2026-04-01',
      quantity: 5100,
      valuationCents: 510_000,
      allocationPercent: 0.5025,
    },
    {
      name: 'SCPI Test',
      symbol: 'SCPI00000001',
      unitPriceCents: 51_000,
      priceDate: '2026-04-01',
      quantity: 9.9,
      valuationCents: 504_900,
      allocationPercent: 0.4975,
    },
  ],
  operations: [
    operation('CONTRIBUTION', 'Versement initial', '2026-01-02', 1_000_000, [
      leg('Fonds Euro Nouvelle Génération', 'LINXEA-FONDS-EURO-NG', 1_000_000, null, null),
    ]),
    operation('ARBITRATION', 'Arbitrage ponctuel', '2026-02-01', 500_000, [
      leg('Fonds Euro Nouvelle Génération', 'LINXEA-FONDS-EURO-NG', -500_000, null, null),
      leg('SCPI Test', 'SCPI00000001', 500_000, 50_000, 10),
    ]),
    operation('MANAGEMENT_FEE', 'Frais de gestion sur UC', '2026-03-01', -5_000, [
      leg('SCPI Test', 'SCPI00000001', -5_000, 50_000, -0.1),
    ]),
    operation('SCPI_INCOME', 'Distribution de revenus de SCPI', '2026-03-15', 10_000, [
      leg('Fonds Euro Nouvelle Génération', 'LINXEA-FONDS-EURO-NG', 10_000, null, null),
    ]),
  ],
};

function operation(
  type: LinxeaDocument['operations'][number]['type'],
  label: string,
  date: string,
  grossAmountCents: number,
  legs: LinxeaDocument['operations'][number]['legs']
) {
  return { type, label, date, grossAmountCents, legs };
}

function leg(
  supportName: string,
  symbol: string,
  amountCents: number,
  unitPriceCents: number | null,
  quantity: number | null
) {
  return {
    supportName,
    symbol,
    amountCents,
    unitPriceCents,
    quantity,
    priceDate: '2026-03-01',
    transactionDate: '2026-03-01',
  };
}
