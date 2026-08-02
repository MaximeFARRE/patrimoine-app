export type CurrencyRate = {
  baseCcy: string;
  quoteCcy: string;
  asof: string;
  rate: number;
};

export type CurrencyConversion = {
  amountCents: number;
  rate: number;
  rateDate: string;
};

export function findCurrencyRate(
  rates: ReadonlyArray<CurrencyRate>,
  baseCurrency: string,
  quoteCurrency: string,
  date: string
): { rate: number; asof: string } | null {
  const base = baseCurrency.trim().toUpperCase();
  const quote = quoteCurrency.trim().toUpperCase();

  if (base === quote) return { rate: 1, asof: date };

  const direct = findLatestRate(rates, base, quote, date);
  if (direct) return { rate: direct.rate, asof: direct.asof };

  const inverse = findLatestRate(rates, quote, base, date);
  if (!inverse || inverse.rate === 0) return null;

  return { rate: 1 / inverse.rate, asof: inverse.asof };
}

export function convertCurrencyCents(
  amountCents: number,
  baseCurrency: string,
  quoteCurrency: string,
  date: string,
  rates: ReadonlyArray<CurrencyRate>
): CurrencyConversion | null {
  const resolved = findCurrencyRate(rates, baseCurrency, quoteCurrency, date);
  if (!resolved) return null;

  return {
    amountCents: Math.round(amountCents * resolved.rate),
    rate: resolved.rate,
    rateDate: resolved.asof,
  };
}

function findLatestRate(
  rates: ReadonlyArray<CurrencyRate>,
  base: string,
  quote: string,
  date: string
): CurrencyRate | null {
  let latest: CurrencyRate | null = null;

  for (const candidate of rates) {
    if (
      candidate.baseCcy.trim().toUpperCase() !== base ||
      candidate.quoteCcy.trim().toUpperCase() !== quote ||
      candidate.asof > date ||
      !Number.isFinite(candidate.rate) ||
      candidate.rate <= 0
    ) {
      continue;
    }

    if (!latest || candidate.asof > latest.asof) latest = candidate;
  }

  return latest;
}
