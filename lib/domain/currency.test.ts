import { describe, expect, it } from 'vitest';

import { convertCurrencyCents, findCurrencyRate, type CurrencyRate } from './currency';

const rates: CurrencyRate[] = [
  { baseCcy: 'USD', quoteCcy: 'EUR', asof: '2026-06-01', rate: 0.9 },
  { baseCcy: 'USD', quoteCcy: 'EUR', asof: '2026-06-03', rate: 0.92 },
  { baseCcy: 'EUR', quoteCcy: 'GBP', asof: '2026-06-02', rate: 0.84 },
];

describe('currency conversion', () => {
  it('uses the latest known rate on or before the valuation date', () => {
    expect(findCurrencyRate(rates, 'usd', 'eur', '2026-06-02')).toEqual({
      rate: 0.9,
      asof: '2026-06-01',
    });
  });

  it('inverts the opposite pair', () => {
    expect(findCurrencyRate(rates, 'GBP', 'EUR', '2026-06-03')).toEqual({
      rate: 1 / 0.84,
      asof: '2026-06-02',
    });
  });

  it('does not use a future rate or silently fall back to parity', () => {
    expect(findCurrencyRate(rates, 'USD', 'EUR', '2026-05-31')).toBeNull();
    expect(findCurrencyRate(rates, 'CHF', 'EUR', '2026-06-03')).toBeNull();
  });

  it('rounds converted cents once at the output boundary', () => {
    expect(convertCurrencyCents(12_345, 'USD', 'EUR', '2026-06-03', rates)).toEqual({
      amountCents: 11_357,
      rate: 0.92,
      rateDate: '2026-06-03',
    });
  });
});
