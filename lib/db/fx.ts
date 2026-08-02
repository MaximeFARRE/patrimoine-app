import type Database from 'better-sqlite3';

import type { CurrencyRate } from '../domain/currency';
import { getDb } from './client';

export function getFxRatesWithDb(db: Database.Database = getDb()): CurrencyRate[] {
  return db
    .prepare(
      `
      SELECT base_ccy AS baseCcy, quote_ccy AS quoteCcy, asof, rate
      FROM fx_rates
      ORDER BY asof DESC, base_ccy, quote_ccy
      `
    )
    .all() as CurrencyRate[];
}
