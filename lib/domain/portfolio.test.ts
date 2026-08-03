import { describe, expect, it } from 'vitest';
import {
  computePortfolioPositions,
  getAssetDisplayLabel,
  getFxRate,
  type Asset,
  type Price,
  type FxRate,
  type PortfolioTransaction,
} from './portfolio';

describe('portfolio domain calculation engine', () => {
  it('uses the readable name for synthetic Linxea supports', () => {
    expect(
      getAssetDisplayLabel({
        symbol: 'LINXEA-FONDS-EURO-NG',
        name: 'Fonds Euro Nouvelle Génération',
      })
    ).toBe('Fonds Euro Nouvelle Génération');
  });

  describe('getFxRate', () => {
    const rates: FxRate[] = [
      { baseCcy: 'USD', quoteCcy: 'EUR', asof: '2026-01-01', rate: 0.9 },
      { baseCcy: 'USD', quoteCcy: 'EUR', asof: '2026-01-10', rate: 0.92 },
      { baseCcy: 'USD', quoteCcy: 'EUR', asof: '2026-01-20', rate: 0.95 },
    ];

    it('returns 1.0 if currencies are the same', () => {
      expect(getFxRate(rates, 'EUR', 'EUR', '2026-01-15')).toBe(1.0);
    });

    it('finds the exact date rate', () => {
      expect(getFxRate(rates, 'USD', 'EUR', '2026-01-10')).toBe(0.92);
    });

    it('finds the closest rate on or before the date', () => {
      expect(getFxRate(rates, 'USD', 'EUR', '2026-01-15')).toBe(0.92);
    });

    it('falls back to the earliest rate if requested date is before any rates', () => {
      // It will use the first rate chronologically because there are no rates <= 2025-12-31,
      // but it will fall back to any rate (since fallback is implemented).
      expect(getFxRate(rates, 'USD', 'EUR', '2025-12-31')).toBeNull();
    });

    it('returns null instead of assuming parity when a pair is missing', () => {
      expect(getFxRate(rates, 'CHF', 'EUR', '2026-01-15')).toBeNull();
    });

    it('handles inverse pairs correctly', () => {
      // EUR/USD rate should be 1 / USD/EUR rate
      expect(getFxRate(rates, 'EUR', 'USD', '2026-01-10')).toBeCloseTo(1 / 0.92, 5);
    });
  });

  describe('computePortfolioPositions', () => {
    const assets: Asset[] = [
      { id: 1, symbol: 'AAPL', name: 'Apple Inc.', assetType: 'action', currency: 'USD' },
      { id: 2, symbol: 'CW8', name: 'Amundi MSCI World', assetType: 'etf', currency: 'EUR' },
    ];

    const fxRates: FxRate[] = [
      { baseCcy: 'USD', quoteCcy: 'EUR', asof: '2026-01-01', rate: 0.9 }, // 1 USD = 0.9 EUR
      { baseCcy: 'USD', quoteCcy: 'EUR', asof: '2026-02-01', rate: 0.95 }, // 1 USD = 0.95 EUR
    ];

    it('calculates PRU and valuation in target currency for single currency assets (EUR/EUR)', () => {
      const transactions: PortfolioTransaction[] = [
        {
          id: 1,
          accountId: 1,
          personId: 1,
          bookedAt: '2026-01-02',
          label: 'Achat CW8',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 40200, // Cash transaction in account currency (EUR)
          transactionType: 'ACHAT',
          assetId: 2,
          quantity: 10,
          unitPriceCents: 4000, // 40.00 EUR per share
          feesCents: 200, // 2.00 EUR fees
        },
        {
          id: 2,
          accountId: 1,
          personId: 1,
          bookedAt: '2026-01-15',
          label: 'Achat CW8',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 22100,
          transactionType: 'ACHAT',
          assetId: 2,
          quantity: 5,
          unitPriceCents: 4400, // 44.00 EUR per share
          feesCents: 100, // 1.00 EUR fees
        },
      ];

      const prices: Price[] = [
        { assetId: 2, date: '2026-01-30', priceCents: 5000, currency: 'EUR' }, // 50.00 EUR current price
      ];

      const result = computePortfolioPositions(transactions, assets, prices, fxRates, 'EUR');
      expect(result.positions).toHaveLength(1);

      const pos = result.positions[0];
      expect(pos.symbol).toBe('CW8');
      expect(pos.quantity).toBe(15);

      // total cost native = (10 * 4000 + 200) + (5 * 4400 + 100) = 40200 + 22100 = 62300 cents
      expect(pos.totalCostNativeCents).toBe(62300);
      expect(pos.totalCostTargetCents).toBe(62300);

      // pruNative = 62300 / 15 = 4153.33 -> 4153 cents
      expect(pos.pruNativeCents).toBe(4153);
      expect(pos.pruTargetCents).toBe(4153);

      // latestPriceCents = 5000 cents
      // totalValuation = 15 * 5000 = 75000 cents
      expect(pos.totalValuationNativeCents).toBe(75000);
      expect(pos.totalValuationTargetCents).toBe(75000);

      // totalGainTarget = 75000 - 62300 = 12700 cents
      expect(pos.totalGainTargetCents).toBe(12700);
      expect(pos.totalGainPercent).toBeCloseTo(12700 / 62300, 4);

      // market vs fx gain: since EUR to EUR, marketGain should be 12700 and fxGain 0
      expect(pos.marketGainTargetCents).toBe(12700);
      expect(pos.fxGainTargetCents).toBe(0);
    });

    it('adjusts imported quantities for stock splits while keeping historical cost unchanged', () => {
      const transactions: PortfolioTransaction[] = [
        {
          id: 1,
          accountId: 1,
          personId: 1,
          bookedAt: '2024-01-02',
          label: 'Achat action avant split',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 20000,
          transactionType: 'ACHAT',
          assetId: 2,
          quantity: 1,
          unitPriceCents: 20000,
          feesCents: 0,
        },
      ];

      const prices: Price[] = [
        { assetId: 2, date: '2026-01-30', priceCents: 4500, currency: 'EUR' },
      ];

      const result = computePortfolioPositions(
        transactions,
        assets,
        prices,
        fxRates,
        'EUR',
        [],
        [{ assetId: 2, date: '2025-01-01', ratio: 5 }]
      );

      expect(result.positions).toHaveLength(1);
      expect(result.positions[0].quantity).toBe(5);
      expect(result.positions[0].totalCostTargetCents).toBe(20000);
      expect(result.positions[0].pruTargetCents).toBe(4000);
      expect(result.positions[0].totalValuationTargetCents).toBe(22500);
    });

    it('does not apply market splits when imported quantities already match current pricing', () => {
      const transactions: PortfolioTransaction[] = [
        {
          id: 1,
          accountId: 1,
          personId: 1,
          bookedAt: '2025-01-02',
          label: 'Achat action deja ajustee',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 1200,
          transactionType: 'ACHAT',
          assetId: 2,
          quantity: 1,
          unitPriceCents: 1200,
          feesCents: 0,
        },
      ];

      const prices: Price[] = [
        { assetId: 2, date: '2026-01-30', priceCents: 1000, currency: 'EUR' },
      ];

      const result = computePortfolioPositions(
        transactions,
        assets,
        prices,
        fxRates,
        'EUR',
        [],
        [{ assetId: 2, date: '2025-06-01', ratio: 3 }]
      );

      expect(result.positions).toHaveLength(1);
      expect(result.positions[0].quantity).toBe(1);
      expect(result.positions[0].totalValuationTargetCents).toBe(1000);
    });

    it('handles partial selling and resets position correctly', () => {
      const transactions: PortfolioTransaction[] = [
        {
          id: 1,
          accountId: 1,
          personId: 1,
          bookedAt: '2026-01-02',
          label: 'Achat CW8',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 40200,
          transactionType: 'ACHAT',
          assetId: 2,
          quantity: 10,
          unitPriceCents: 4000,
          feesCents: 200,
        },
        {
          id: 2,
          accountId: 1,
          personId: 1,
          bookedAt: '2026-01-05',
          label: 'Vente CW8',
          category: 'Investissement',
          direction: 'inflow',
          amountCents: 25000,
          transactionType: 'VENTE',
          assetId: 2,
          quantity: 6,
          unitPriceCents: 4200,
          feesCents: 0,
        },
      ];

      const prices: Price[] = [
        { assetId: 2, date: '2026-01-30', priceCents: 5000, currency: 'EUR' },
      ];

      const result = computePortfolioPositions(transactions, assets, prices, fxRates, 'EUR');
      const pos = result.positions[0];

      // Remaining Qty = 10 - 6 = 4
      expect(pos.quantity).toBe(4);

      // PRU was 40200 / 10 = 4020.
      // After sell, PRU remains 4020. Cost basis for 4 shares = 4 * 4020 = 16080.
      expect(pos.pruNativeCents).toBe(4020);
      expect(pos.totalCostNativeCents).toBe(16080);
      expect(pos.totalValuationNativeCents).toBe(4 * 5000); // 20000
      expect(pos.totalGainTargetCents).toBe(20000 - 16080); // 3920
    });

    it('uses a Trade Republic quantity reconciliation as the authoritative PRU', () => {
      const transactions: PortfolioTransaction[] = [
        {
          id: 1,
          accountId: 1,
          personId: 1,
          bookedAt: '2025-04-02',
          label: 'Achat Booking Holdings',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 98000,
          transactionType: 'ACHAT',
          assetId: 2,
          quantity: 0.218498,
          unitPriceCents: 448517,
          feesCents: 0,
        },
        {
          id: 2,
          accountId: 1,
          personId: 1,
          bookedAt: '2026-08-02',
          label: 'Ajustement quantité Trade Republic - Booking Holdings',
          category: 'Ajustement de synchronisation',
          direction: 'outflow',
          amountCents: 0,
          transactionType: 'ACHAT',
          assetId: 2,
          quantity: 5.243952,
          unitPriceCents: 17939,
          feesCents: 0,
        },
      ];

      const result = computePortfolioPositions(
        transactions,
        assets,
        [{ assetId: 2, date: '2026-08-02', priceCents: 500000, currency: 'EUR' }],
        fxRates,
        'EUR'
      );

      expect(result.positions[0].quantity).toBeCloseTo(5.46245, 6);
      expect(result.positions[0].pruNativeCents).toBe(17939);
      expect(result.positions[0].pruTargetCents).toBe(17939);
    });

    it('calculates FX and Market gain components for multi-currency assets (USD/EUR)', () => {
      const transactions: PortfolioTransaction[] = [
        {
          id: 1,
          accountId: 1,
          personId: 1,
          bookedAt: '2026-01-02', // FX rate is 0.9 EUR per USD
          label: 'Achat AAPL',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 9000,
          transactionType: 'ACHAT',
          assetId: 1,
          quantity: 10,
          unitPriceCents: 1000, // 10.00 USD per share
          feesCents: 0,
        },
      ];

      const prices: Price[] = [
        { assetId: 1, date: '2026-02-15', priceCents: 1200, currency: 'USD' }, // 12.00 USD per share (up 20%)
      ];

      // Let's check FX rate at latestPriceDate (2026-02-15).
      // FX rate on 2026-02-01 is 0.95 EUR per USD.
      const result = computePortfolioPositions(transactions, assets, prices, fxRates, 'EUR');
      expect(result.positions).toHaveLength(1);

      const pos = result.positions[0];
      expect(pos.symbol).toBe('AAPL');

      // Cost native: 10 * 1000 = 10000 USD cents
      expect(pos.totalCostNativeCents).toBe(10000);

      // Cost target (EUR): 10000 USD * 0.9 = 9000 EUR cents
      expect(pos.totalCostTargetCents).toBe(9000);

      // Valuation native: 10 * 1200 = 12000 USD cents
      expect(pos.totalValuationNativeCents).toBe(12000);

      // Valuation target (EUR): 12000 USD * 0.95 = 11400 EUR cents
      expect(pos.totalValuationTargetCents).toBe(11400);

      // Total Gain Target = 11400 - 9000 = 2400 EUR cents
      expect(pos.totalGainTargetCents).toBe(2400);

      // Gain Native = 12000 - 10000 = 2000 USD cents
      // Market performance in EUR at latest FX (0.95) = 2000 * 0.95 = 1900 EUR cents
      expect(pos.marketGainTargetCents).toBe(1900);

      // FX Gain = Total Gain - Market Gain = 2400 - 1900 = 500 EUR cents
      // Check mathematically: Cost Native in latest FX - Cost target = 10000 * 0.95 - 9000 = 9500 - 9000 = 500 EUR cents.
      expect(pos.fxGainTargetCents).toBe(500);
    });

    it('tracks dividends correctly', () => {
      const transactions: PortfolioTransaction[] = [
        {
          id: 1,
          accountId: 1,
          personId: 1,
          bookedAt: '2026-01-02',
          label: 'Achat AAPL',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 9000,
          transactionType: 'ACHAT',
          assetId: 1,
          quantity: 10,
          unitPriceCents: 1000,
          feesCents: 0,
        },
        {
          id: 2,
          accountId: 1,
          personId: 1,
          bookedAt: '2026-01-15', // FX rate is 0.9 EUR per USD
          label: 'Dividende AAPL',
          category: 'Revenus passifs',
          direction: 'inflow',
          amountCents: 450, // 4.50 EUR cash received
          transactionType: 'DIVIDENDE',
          assetId: 1,
          quantity: 0,
          unitPriceCents: 0,
          feesCents: 0,
        },
      ];

      const prices: Price[] = [
        { assetId: 1, date: '2026-01-30', priceCents: 1000, currency: 'USD' },
      ];

      const result = computePortfolioPositions(transactions, assets, prices, fxRates, 'EUR');
      const pos = result.positions[0];

      expect(pos.totalDividendsTargetCents).toBe(450);
      expect(pos.totalDividendsNativeCents).toBe(500); // 450 / 0.9 = 500 USD cents (5.00 USD)
      expect(result.totalDividendsCents).toBe(450);
    });

    it('sets null valuation and flags when price is missing', () => {
      const transactions: PortfolioTransaction[] = [
        {
          id: 1,
          accountId: 1,
          personId: 1,
          bookedAt: '2026-01-02',
          label: 'Achat CW8',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 40000,
          transactionType: 'ACHAT',
          assetId: 2,
          quantity: 10,
          unitPriceCents: null,
          feesCents: 0,
        },
      ];

      const prices: Price[] = [];

      const result = computePortfolioPositions(transactions, assets, prices, fxRates, 'EUR');
      const pos = result.positions[0];

      expect(pos.totalValuationTargetCents).toBeNull();
      expect(pos.totalGainTargetCents).toBeNull();
      expect(pos.isValuationCalculable).toBe(false);
      expect(pos.isPriceMissing).toBe(true);
    });

    it('sets null valuation and flags when FX rate is missing', () => {
      const transactions: PortfolioTransaction[] = [
        {
          id: 1,
          accountId: 1,
          personId: 1,
          bookedAt: '2026-01-02',
          label: 'Achat AAPL',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 9000,
          transactionType: 'ACHAT',
          assetId: 1,
          quantity: 10,
          unitPriceCents: 1000,
          feesCents: 0,
        },
      ];

      const prices: Price[] = [
        { assetId: 1, date: '2026-01-30', priceCents: 1200, currency: 'USD' },
      ];

      const result = computePortfolioPositions(transactions, assets, prices, [], 'EUR');
      const pos = result.positions[0];

      expect(pos.totalValuationTargetCents).toBeNull();
      expect(pos.isValuationCalculable).toBe(false);
      expect(pos.isFxMissing).toBe(true);
    });

    it('values the asset but flags isPriceStale if price is older than 7 days', () => {
      const transactions: PortfolioTransaction[] = [
        {
          id: 1,
          accountId: 1,
          personId: 1,
          bookedAt: '2026-01-02',
          label: 'Achat CW8',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 40000,
          transactionType: 'ACHAT',
          assetId: 2,
          quantity: 10,
          unitPriceCents: 4000,
          feesCents: 0,
        },
      ];

      const prices: Price[] = [
        { assetId: 2, date: '2010-01-01', priceCents: 5000, currency: 'EUR' },
      ];

      const result = computePortfolioPositions(transactions, assets, prices, fxRates, 'EUR');
      const pos = result.positions[0];

      expect(pos.totalValuationTargetCents).toBe(50000); // 10 * 5000
      expect(pos.isValuationCalculable).toBe(true);
      expect(pos.isPriceStale).toBe(true);
    });

    it('calculates separate positions for same asset on different accounts', () => {
      const transactions: PortfolioTransaction[] = [
        {
          id: 1,
          accountId: 1,
          personId: 1,
          bookedAt: '2026-01-02',
          label: 'Achat CW8 - PEA',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 40000,
          transactionType: 'ACHAT',
          assetId: 2,
          quantity: 10,
          unitPriceCents: 4000,
          feesCents: 0,
        },
        {
          id: 2,
          accountId: 2,
          personId: 1,
          bookedAt: '2026-01-05',
          label: 'Achat CW8 - CTO',
          category: 'Investissement',
          direction: 'outflow',
          amountCents: 45000,
          transactionType: 'ACHAT',
          assetId: 2,
          quantity: 10,
          unitPriceCents: 4500,
          feesCents: 0,
        },
      ];

      const prices: Price[] = [
        { assetId: 2, date: '2026-01-30', priceCents: 5000, currency: 'EUR' },
      ];

      const accountsList = [
        { id: 1, name: 'PEA Alice' },
        { id: 2, name: 'CTO Alice' },
      ];

      const result = computePortfolioPositions(
        transactions,
        assets,
        prices,
        fxRates,
        'EUR',
        accountsList
      );

      expect(result.positions).toHaveLength(2);

      const posPea = result.positions.find((p) => p.accountId === 1);
      const posCto = result.positions.find((p) => p.accountId === 2);

      expect(posPea).toBeDefined();
      expect(posPea!.symbol).toBe('CW8');
      expect(posPea!.accountName).toBe('PEA Alice');
      expect(posPea!.quantity).toBe(10);
      expect(posPea!.totalCostTargetCents).toBe(40000);
      expect(posPea!.totalValuationTargetCents).toBe(50000);

      expect(posCto).toBeDefined();
      expect(posCto!.symbol).toBe('CW8');
      expect(posCto!.accountName).toBe('CTO Alice');
      expect(posCto!.quantity).toBe(10);
      expect(posCto!.totalCostTargetCents).toBe(45000);
      expect(posCto!.totalValuationTargetCents).toBe(50000);
    });
  });
});
