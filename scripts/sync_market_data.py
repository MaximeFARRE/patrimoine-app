#!/usr/bin/env python3
import sys
import os
import sqlite3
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

BENCHMARK_PROXIES = {
    'MSCI_WORLD': 'CW8.PA',
    'SP500': 'SXR8.DE',
    'NASDAQ100': 'SXRV.DE',
    'MSCI_EMERGING': 'PAEEM.PA',
    'STOXX_EUROPE_600': 'ETZ.PA',
    'MSCI_EUROPE_SMALL': 'EXSE.DE',
    'ESTR': 'XEON.DE',
}

def ensure_market_table(cursor):
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS asset_market_data (
          asset_id INTEGER PRIMARY KEY REFERENCES assets(id) ON DELETE CASCADE,
          market_symbol TEXT NOT NULL,
          note TEXT,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    """)

    for symbol, ticker in DEFAULT_TICKER_MAP.items():
        cursor.execute("""
            INSERT OR IGNORE INTO asset_market_data(asset_id, market_symbol, note)
            SELECT id, ?, 'default'
            FROM assets
            WHERE symbol = ?
        """, (ticker, symbol))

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

def normalize_market_currency(currency, price):
    if currency in ("GBp", "GBX"):
        return "GBP", price / 100
    return (currency or "").upper(), price

def fetch_fx_rate(cursor, base_ccy, quote_ccy):
    if base_ccy == quote_ccy:
        return 1.0, None

    ticker = f"{base_ccy}{quote_ccy}=X"
    ticker_obj = yf.Ticker(ticker)
    df = ticker_obj.history(period="5d")
    if df.empty:
        inverse_ticker = f"{quote_ccy}{base_ccy}=X"
        inverse_obj = yf.Ticker(inverse_ticker)
        inverse_df = inverse_obj.history(period="5d")
        if inverse_df.empty:
            raise ValueError(f"No FX data returned for {ticker} or {inverse_ticker}")
        latest = inverse_df.iloc[-1]
        return 1 / float(latest['Close']), latest.name.strftime('%Y-%m-%d')

    latest = df.iloc[-1]
    return float(latest['Close']), latest.name.strftime('%Y-%m-%d')

def sync_market_data():
    # Resolve SQLite database path
    if len(sys.argv) > 1:
        db_path = sys.argv[1]
    else:
        # Default path relative to project root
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
    except Exception as e:
        print(f"Error connecting to database: {e}", file=sys.stderr)
        sys.exit(1)

    ensure_market_table(cursor)
    conn.commit()

    # 1. Sync Asset Prices
    try:
        cursor.execute("""
            SELECT assets.id, assets.symbol, assets.currency, assets.asset_type, asset_market_data.market_symbol
            FROM assets
            LEFT JOIN asset_market_data ON asset_market_data.asset_id = assets.id
        """)
        assets = cursor.fetchall()
    except Exception as e:
        print(f"Error querying assets table: {e}", file=sys.stderr)
        conn.close()
        sys.exit(1)

    print(f"Found {len(assets)} assets to update.")
    success_count = 0
    failure_count = 0

    for asset_id, symbol, currency, asset_type, market_symbol in assets:
        ticker = market_symbol or DEFAULT_TICKER_MAP.get(symbol, symbol)
        # Standard fallback rules:
        # Crypto: if ticker is 3 chars, Yahoo usually uses SYMBOL-USD
        if asset_type == 'crypto' and '-' not in ticker:
            ticker = f"{ticker}-{currency}"

        print(f"Fetching {symbol} (Yahoo Ticker: {ticker})...")
        try:
            ticker_obj = yf.Ticker(ticker)
            df = ticker_obj.history(period="5d")
            if df.empty:
                print(f"Warning: No price data returned for {ticker}")
                failure_count += 1
                continue

            latest_row = df.iloc[-1]
            price = float(latest_row['Close'])
            date_str = latest_row.name.strftime('%Y-%m-%d')
            market_currency, normalized_price = normalize_market_currency(
                ticker_obj.fast_info.get('currency'),
                price,
            )

            converted_price = normalized_price
            if market_currency and market_currency != currency:
                rate, fx_date = fetch_fx_rate(cursor, market_currency, currency)
                converted_price = normalized_price * rate
                if fx_date:
                    cursor.execute("""
                        INSERT OR REPLACE INTO fx_rates (base_ccy, quote_ccy, asof, rate)
                        VALUES (?, ?, ?, ?)
                    """, (market_currency, currency, fx_date, rate))
                print(
                    f"-> converted {price:.4f} {market_currency} to {converted_price:.4f} {currency}"
                )

            price_cents = int(round(converted_price * 100))

            cursor.execute("""
                INSERT OR REPLACE INTO prices (asset_id, date, price_cents, currency, source)
                VALUES (?, ?, ?, ?, 'yfinance')
            """, (asset_id, date_str, price_cents, currency))
            print(f"-> {symbol} price updated to {converted_price:.2f} {currency} ({date_str})")
            success_count += 1
        except Exception as e:
            print(f"-> Error syncing {symbol}: {e}", file=sys.stderr)
            failure_count += 1

    for benchmark_key, proxy_ticker in BENCHMARK_PROXIES.items():
        print(f"Fetching {benchmark_key} benchmark ({proxy_ticker})...")
        try:
            benchmark_df = yf.Ticker(proxy_ticker).history(period="5d")
            if benchmark_df.empty:
                raise ValueError(f"No benchmark data returned for {proxy_ticker}")
            benchmark_row = benchmark_df.dropna(subset=['Close']).iloc[-1]
            cursor.execute("""
                INSERT OR REPLACE INTO benchmark_prices (
                  benchmark_key, date, price_cents, currency, source
                ) VALUES (?, ?, ?, 'EUR', 'yfinance_proxy')
            """, (
                benchmark_key,
                benchmark_row.name.strftime('%Y-%m-%d'),
                int(round(float(benchmark_row['Close']) * 100)),
            ))
            print(f"-> {benchmark_key} benchmark updated.")
        except Exception as e:
            print(f"-> Error syncing {benchmark_key}: {e}", file=sys.stderr)
            failure_count += 1

    # 2. Sync FX Rates
    try:
        cursor.execute("SELECT DISTINCT currency FROM assets WHERE currency != 'EUR'")
        currencies = [r[0] for r in cursor.fetchall()]
    except Exception as e:
        print(f"Error querying asset currencies: {e}", file=sys.stderr)
        currencies = []

    print(f"Found {len(currencies)} foreign currencies to sync with EUR.")
    fx_success_count = 0
    fx_failure_count = 0

    for base_ccy in currencies:
        ticker = f"{base_ccy}EUR=X"
        print(f"Fetching exchange rate for {base_ccy}/EUR (Yahoo Ticker: {ticker})...")
        try:
            ticker_obj = yf.Ticker(ticker)
            df = ticker_obj.history(period="5d")
            if df.empty:
                print(f"Warning: No exchange rate data returned for {ticker}")
                fx_failure_count += 1
                continue

            latest_row = df.iloc[-1]
            rate = float(latest_row['Close'])
            asof_str = latest_row.name.strftime('%Y-%m-%d')

            cursor.execute("""
                INSERT OR REPLACE INTO fx_rates (base_ccy, quote_ccy, asof, rate)
                VALUES (?, 'EUR', ?, ?)
            """, (base_ccy, asof_str, rate))
            print(f"-> {base_ccy}/EUR rate updated to {rate:.4f} ({asof_str})")
            fx_success_count += 1
        except Exception as e:
            print(f"-> Error syncing FX rate {base_ccy}: {e}", file=sys.stderr)
            fx_failure_count += 1

    # Commit changes and close
    try:
        conn.commit()
        print("Database changes committed successfully.")
    except Exception as e:
        print(f"Error committing database changes: {e}", file=sys.stderr)
    finally:
        conn.close()

    print("\n--- Sync Summary ---")
    print(f"Assets: {success_count} success, {failure_count} failure")
    print(f"FX Rates: {fx_success_count} success, {fx_failure_count} failure")
    print("--------------------")

    if failure_count > 0 or fx_failure_count > 0:
        print("Completed with some errors.")
    else:
        print("Completed successfully.")

if __name__ == '__main__':
    sync_market_data()
