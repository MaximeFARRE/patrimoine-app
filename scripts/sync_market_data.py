#!/usr/bin/env python3
import sys
import os
import sqlite3
import yfinance as yf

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

    # 1. Sync Asset Prices
    try:
        cursor.execute("SELECT id, symbol, currency, asset_type FROM assets")
        assets = cursor.fetchall()
    except Exception as e:
        print(f"Error querying assets table: {e}", file=sys.stderr)
        conn.close()
        sys.exit(1)

    # Predefined ticker mappings for demo out-of-the-box support
    TICKER_MAP = {
        'CW8': 'CW8.PA',
        'BTC': 'BTC-USD',
        'AAPL': 'AAPL',
    }

    print(f"Found {len(assets)} assets to update.")
    success_count = 0
    failure_count = 0

    for asset_id, symbol, currency, asset_type in assets:
        ticker = TICKER_MAP.get(symbol, symbol)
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
            price_cents = int(round(price * 100))

            cursor.execute("""
                INSERT OR REPLACE INTO prices (asset_id, date, price_cents, currency, source)
                VALUES (?, ?, ?, ?, 'yfinance')
            """, (asset_id, date_str, price_cents, currency))
            print(f"-> {symbol} price updated to {price:.2f} {currency} ({date_str})")
            success_count += 1
        except Exception as e:
            print(f"-> Error syncing {symbol}: {e}", file=sys.stderr)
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
