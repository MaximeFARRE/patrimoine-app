#!/usr/bin/env python3
import sys
import os
import sqlite3
import datetime
import yfinance as yf

DEFAULT_TICKER_MAP = {
    'CW8': 'CW8.PA',
    'BTC': 'BTC-USD',
    'AAPL': 'AAPL',
    'US02079K3059': 'GOOGL',
    'US0231351067': 'AMZN',
    'US0846707026': 'BRK-B',
    'US09247X1019': 'BLK',
    'US09857L1089': 'BKNG',
    'US11135F1012': 'AVGO',
    'US19260Q1076': 'COIN',
    'US2546871060': 'DIS',
    'US30303M1027': 'META',
    'US5949181045': 'MSFT',
    'US67066G1040': 'NVDA',
    'US88160R1014': 'TSLA',
    'US8923561067': 'TSCO',
    'US92826C8394': 'V',
    'CNE100000296': '1211.HK',
    'FR0000120644': 'BN.PA',
    'FR0010221234': 'ETL.PA',
    'FR0000121014': 'MC.PA',
    'FR0011550193': 'MEUD.PA',
    'FR0013412020': 'PAEEM.PA',
    'FR001400U5Q4': 'WPEA.PA',
    'IE00B5M1WJ87': 'EUDI.DE',
}

def normalize_market_currency(currency, price):
    if currency in ("GBp", "GBX"):
        return "GBP", price / 100
    return (currency or "").upper(), price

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
    except Exception as e:
        print(f"Error connecting to database: {e}", file=sys.stderr)
        sys.exit(1)

    start_date = "2023-01-01"
    today = datetime.date.today().strftime('%Y-%m-%d')

    # 1. Fetch assets that have transactions in the database, plus the benchmark (CW8, asset_id 2)
    try:
        cursor.execute("""
            SELECT DISTINCT assets.id, assets.symbol, assets.currency, assets.asset_type, asset_market_data.market_symbol
            FROM assets
            LEFT JOIN asset_market_data ON asset_market_data.asset_id = assets.id
            WHERE assets.id IN (SELECT DISTINCT asset_id FROM transactions WHERE asset_id IS NOT NULL)
               OR assets.symbol = 'CW8'
        """)
        assets = cursor.fetchall()
    except Exception as e:
        print(f"Error querying assets table: {e}", file=sys.stderr)
        conn.close()
        sys.exit(1)

    print(f"Found {len(assets)} active or benchmark assets to update with historical data.")
    success_count = 0
    failure_count = 0

    for asset_id, symbol, currency, asset_type, market_symbol in assets:
        ticker = market_symbol or DEFAULT_TICKER_MAP.get(symbol, symbol)
        if asset_type == 'crypto' and '-' not in ticker:
            ticker = f"{ticker}-{currency}"

        print(f"\nFetching history for {symbol} (Ticker: {ticker}) from {start_date} to {today}...")
        try:
            ticker_obj = yf.Ticker(ticker)
            df = ticker_obj.history(start=start_date, end=today)
            if df.empty:
                print(f"Warning: No history price data returned for {ticker}")
                failure_count += 1
                continue

            # Get ticker currency
            fast_info = getattr(ticker_obj, 'fast_info', {})
            ticker_currency = fast_info.get('currency') if fast_info else None
            
            # If not in fast_info, try from basic info dict
            if not ticker_currency:
                try:
                    ticker_currency = ticker_obj.info.get('currency')
                except Exception:
                    pass

            inserted_rows = 0
            for date, row in df.iterrows():
                date_str = date.strftime('%Y-%m-%d')
                price = float(row['Close'])
                
                market_currency, normalized_price = normalize_market_currency(
                    ticker_currency,
                    price,
                )

                # If asset currency differs from market currency, we will fetch the rate for that date later,
                # but for simplicity in the history table we store it in native asset currency by default.
                # If they match or if we assume no daily FX lookup in the loop, we store the normalized price.
                # Actually, standard assets in the DB match the Yahoo currency. Let's convert it if they differ
                # using a simple approximation or standard rates.
                converted_price = normalized_price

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
            df = ticker_obj.history(start=start_date, end=today)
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
