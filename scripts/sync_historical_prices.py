#!/usr/bin/env python3
import sys
import os
import sqlite3
import datetime
import math
import yfinance as yf

DEFAULT_TICKER_MAP = {
    'CW8': 'CW8.PA',
    'FR0010315770': 'WLD.PA',
    'BTC': 'BTC-USD',
    'AAPL': 'AAPL',
    'US02079K3059': 'GOOGL',
    'US0231351067': 'AMZN',
    'US0378331005': 'AAPL',
    'US0846707026': 'BRK-B',
    'US09247X1019': 'BLK',
    'US09857L1089': 'BKNG',
    'US11135F1012': 'AVGO',
    'US19260Q1076': 'COIN',
    'US2546871060': 'DIS',
    'US30303M1027': 'META',
    'US5949181045': 'MSFT',
    'US64110L1061': 'NFLX',
    'US67066G1040': 'NVDA',
    'US88160R1014': 'TSLA',
    'US8923561067': 'TSCO',
    'US92826C8394': 'V',
    'CNE100000296': '1211.HK',
    'FR0000120644': 'BN.PA',
    'FR0010221234': 'ETL.PA',
    'FR0000121014': 'MC.PA',
    'FR0011550193': 'ETZ.PA',
    'FR0013412020': 'PAEEM.PA',
    'FR001400U5Q4': 'WPEA.PA',
    'IE00B5M1WJ87': 'EUDI.DE',
}

MSCI_WORLD_BENCHMARK_SYMBOLS = {
    'FR0010315770',
    'CW8',
    'FR001400U5Q4',
    'WPEA',
    'IWDA',
}

BENCHMARK_PROXIES = {
    'MSCI_WORLD': 'CW8.PA',
    'SP500': 'SXR8.DE',
    'NASDAQ100': 'SXRV.DE',
    'MSCI_EMERGING': 'PAEEM.PA',
    'STOXX_EUROPE_600': 'ETZ.PA',
    'MSCI_EUROPE_SMALL': 'EXSE.DE',
    'ESTR': 'XEON.DE',
}

def get_benchmark_start_date(global_start_date):
    first_transaction_date = datetime.date.fromisoformat(global_start_date)
    previous_month_end = first_transaction_date.replace(day=1) - datetime.timedelta(days=1)
    return previous_month_end.replace(day=1).isoformat()

def normalize_market_currency(currency, price):
    if currency in ("GBp", "GBX"):
        return "GBP", price / 100
    return (currency or "").upper(), price

def fetch_fx_history(base_ccy, quote_ccy, start_date, end_date):
    if base_ccy == quote_ccy:
        return {}

    ticker = f"{base_ccy}{quote_ccy}=X"
    ticker_obj = yf.Ticker(ticker)
    df = ticker_obj.history(start=start_date, end=end_date)
    if df.empty:
        inverse_ticker = f"{quote_ccy}{base_ccy}=X"
        inverse_obj = yf.Ticker(inverse_ticker)
        inverse_df = inverse_obj.history(start=start_date, end=end_date)
        if inverse_df.empty:
            raise ValueError(f"No FX history returned for {ticker} or {inverse_ticker}")
        return {
            date.strftime('%Y-%m-%d'): 1 / float(row['Close'])
            for date, row in inverse_df.iterrows()
        }

    return {date.strftime('%Y-%m-%d'): float(row['Close']) for date, row in df.iterrows()}

def get_rate_on_or_before(fx_history, date_str):
    if not fx_history:
        return 1.0
    if date_str in fx_history:
        return fx_history[date_str]

    previous_dates = [date for date in fx_history.keys() if date <= date_str]
    if previous_dates:
        return fx_history[max(previous_dates)]

    return fx_history[min(fx_history.keys())]

def sync_historical_prices():
    # Resolve SQLite database path
    if len(sys.argv) > 1:
        db_path = sys.argv[1]
    else:
        script_dir = os.path.dirname(os.path.abspath(__file__))
        project_root = os.path.dirname(script_dir)
        db_path = os.path.join(project_root, 'data', 'patrimoine.db')

    print(f"Connecting to SQLite database at: {db_path}")
    if not os.path.exists(db_path):
        print(f"Error: Database file does not exist at {db_path}", file=sys.stderr)
        sys.exit(1)

    try:
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS asset_splits (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
              date TEXT NOT NULL,
              ratio REAL NOT NULL CHECK (ratio > 0),
              source TEXT NOT NULL DEFAULT 'manual',
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              UNIQUE(asset_id, date)
            )
        """)
        cursor.execute("""
            CREATE INDEX IF NOT EXISTS idx_asset_splits_asset_date
            ON asset_splits(asset_id, date)
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS benchmark_prices (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              benchmark_key TEXT NOT NULL,
              date TEXT NOT NULL,
              price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
              currency TEXT NOT NULL DEFAULT 'EUR',
              source TEXT NOT NULL,
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              UNIQUE(benchmark_key, date)
            )
        """)
    except Exception as e:
        print(f"Error connecting to database: {e}", file=sys.stderr)
        sys.exit(1)

    today = datetime.date.today().strftime('%Y-%m-%d')

    try:
        cursor.execute("""
            SELECT MIN(booked_at)
            FROM transactions
            WHERE asset_id IS NOT NULL AND transaction_type = 'ACHAT'
        """)
        global_start_date = cursor.fetchone()[0] or today
    except Exception as e:
        print(f"Error querying the first portfolio purchase: {e}", file=sys.stderr)
        conn.close()
        sys.exit(1)

    # 1. Fetch active assets and any available MSCI World benchmark proxy.
    try:
        cursor.execute("""
            SELECT
                assets.id,
                assets.symbol,
                assets.currency,
                assets.asset_type,
                asset_market_data.market_symbol,
                assets.name,
                MIN(CASE WHEN transactions.transaction_type = 'ACHAT' THEN transactions.booked_at END)
            FROM assets
            LEFT JOIN asset_market_data ON asset_market_data.asset_id = assets.id
            LEFT JOIN transactions ON transactions.asset_id = assets.id
            WHERE assets.id IN (SELECT DISTINCT asset_id FROM transactions WHERE asset_id IS NOT NULL)
               OR UPPER(assets.symbol) IN ('FR0010315770', 'CW8', 'FR001400U5Q4', 'WPEA', 'IWDA')
               OR UPPER(assets.name) LIKE '%MSCI WORLD%'
            GROUP BY assets.id, assets.symbol, assets.currency, assets.asset_type, asset_market_data.market_symbol, assets.name
        """)
        assets = cursor.fetchall()
    except Exception as e:
        print(f"Error querying assets table: {e}", file=sys.stderr)
        conn.close()
        sys.exit(1)

    print(f"Found {len(assets)} active or benchmark assets to update with historical data.")
    success_count = 0
    failure_count = 0

    benchmark_start_date = get_benchmark_start_date(global_start_date)

    for asset_id, symbol, currency, asset_type, market_symbol, asset_name, first_purchase_date in assets:
        ticker = market_symbol or DEFAULT_TICKER_MAP.get(symbol, symbol)
        if asset_type == 'crypto' and '-' not in ticker:
            ticker = f"{ticker}-{currency}"

        is_msci_world_benchmark = (
            symbol.upper() in MSCI_WORLD_BENCHMARK_SYMBOLS
            or 'MSCI WORLD' in asset_name.upper()
        )
        start_date = (
            benchmark_start_date
            if is_msci_world_benchmark
            else first_purchase_date or global_start_date
        )

        print(f"\nFetching history for {symbol} (Ticker: {ticker}) from {start_date} to {today}...")
        try:
            ticker_obj = yf.Ticker(ticker)
            df = ticker_obj.history(start=start_date, end=today, actions=True)
            if df.empty:
                print(f"Warning: No history price data returned for {ticker}")
                failure_count += 1
                continue

            if 'Stock Splits' in df.columns:
                split_rows = df[df['Stock Splits'] != 0]
                for split_date, split_row in split_rows.iterrows():
                    cursor.execute("""
                        INSERT OR REPLACE INTO asset_splits (asset_id, date, ratio, source)
                        VALUES (?, ?, ?, 'yfinance_history')
                    """, (asset_id, split_date.strftime('%Y-%m-%d'), float(split_row['Stock Splits'])))

            # Get ticker currency
            fast_info = getattr(ticker_obj, 'fast_info', {})
            ticker_currency = fast_info.get('currency') if fast_info else None
            
            # If not in fast_info, try from basic info dict
            if not ticker_currency:
                try:
                    ticker_currency = ticker_obj.info.get('currency')
                except Exception:
                    pass

            first_price = float(df.iloc[0]['Close'])
            market_currency, _ = normalize_market_currency(ticker_currency, first_price)

            fx_history = {}
            if market_currency and market_currency != currency:
                fx_history = fetch_fx_history(market_currency, currency, start_date, today)
                print(f"-> converting {market_currency} prices to {currency}")

            inserted_rows = 0
            for date, row in df.iterrows():
                date_str = date.strftime('%Y-%m-%d')
                price = float(row['Close'])
                if not math.isfinite(price):
                    continue
                
                market_currency, normalized_price = normalize_market_currency(
                    ticker_currency,
                    price,
                )

                converted_price = normalized_price
                if market_currency and market_currency != currency:
                    converted_price = normalized_price * get_rate_on_or_before(fx_history, date_str)

                price_cents = int(round(converted_price * 100))

                cursor.execute("""
                    INSERT OR REPLACE INTO prices (asset_id, date, price_cents, currency, source)
                    VALUES (?, ?, ?, ?, 'yfinance_history')
                """, (asset_id, date_str, price_cents, currency))
                inserted_rows += 1

            print(f"-> Inserted {inserted_rows} historical price rows for {symbol}.")
            success_count += 1
        except Exception as e:
            print(f"-> Error syncing history for {symbol}: {e}", file=sys.stderr)
            failure_count += 1

    for benchmark_key, proxy_ticker in BENCHMARK_PROXIES.items():
        print(f"\nFetching {benchmark_key} benchmark history with {proxy_ticker}...")
        try:
            benchmark_df = yf.Ticker(proxy_ticker).history(
                start=benchmark_start_date,
                end=today,
            )
            if benchmark_df.empty:
                raise ValueError(f"No benchmark history returned for {proxy_ticker}")

            inserted_benchmark_rows = 0
            for date, row in benchmark_df.iterrows():
                price = float(row['Close'])
                if not math.isfinite(price):
                    continue
                cursor.execute("""
                    INSERT OR REPLACE INTO benchmark_prices (
                      benchmark_key, date, price_cents, currency, source
                    ) VALUES (?, ?, ?, 'EUR', 'yfinance_proxy_history')
                """, (
                    benchmark_key,
                    date.strftime('%Y-%m-%d'),
                    int(round(price * 100)),
                ))
                inserted_benchmark_rows += 1
            print(f"-> Inserted {inserted_benchmark_rows} rows for {benchmark_key}.")
        except Exception as e:
            print(f"-> Error syncing {benchmark_key}: {e}", file=sys.stderr)
            failure_count += 1

    # 2. Sync FX Rates historically for non-EUR currencies
    try:
        cursor.execute("SELECT DISTINCT currency FROM assets WHERE currency != 'EUR'")
        currencies = [r[0] for r in cursor.fetchall()]
    except Exception as e:
        print(f"Error querying asset currencies: {e}", file=sys.stderr)
        currencies = []

    print(f"\nFound {len(currencies)} foreign currencies to sync historically with EUR.")
    fx_success_count = 0
    fx_failure_count = 0

    for base_ccy in currencies:
        ticker = f"{base_ccy}EUR=X"
        print(f"\nFetching exchange rate history for {base_ccy}/EUR (Ticker: {ticker})...")
        try:
            ticker_obj = yf.Ticker(ticker)
            df = ticker_obj.history(start=global_start_date, end=today)
            if df.empty:
                print(f"Warning: No exchange rate history returned for {ticker}")
                fx_failure_count += 1
                continue

            inserted_fx = 0
            for date, row in df.iterrows():
                asof_str = date.strftime('%Y-%m-%d')
                rate = float(row['Close'])

                cursor.execute("""
                    INSERT OR REPLACE INTO fx_rates (base_ccy, quote_ccy, asof, rate)
                    VALUES (?, 'EUR', ?, ?)
                """, (base_ccy, asof_str, rate))
                inserted_fx += 1

            print(f"-> Inserted {inserted_fx} historical FX rate rows for {base_ccy}/EUR.")
            fx_success_count += 1
        except Exception as e:
            print(f"-> Error syncing history for FX rate {base_ccy}: {e}", file=sys.stderr)
            fx_failure_count += 1

    # Commit changes and close
    try:
        conn.commit()
        print("\nDatabase changes committed successfully.")
    except Exception as e:
        print(f"Error committing database changes: {e}", file=sys.stderr)
    finally:
        conn.close()

    print("\n--- History Sync Summary ---")
    print(f"Assets: {success_count} success, {failure_count} failure")
    print(f"FX Rates: {fx_success_count} success, {fx_failure_count} failure")
    print("----------------------------")

if __name__ == '__main__':
    sync_historical_prices()
