#!/usr/bin/env python3
import datetime
import os
import sqlite3
import sys

import yfinance as yf


def resolve_database_path():
    if len(sys.argv) > 1:
        return sys.argv[1]
    project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(project_root, 'data', 'patrimoine.db')


def get_security_metadata(symbol, cache):
    if symbol in cache:
        return cache[symbol]
    try:
        info = yf.Ticker(symbol).info
        metadata = (info.get('sector'), info.get('country'))
    except Exception:
        metadata = (None, None)
    cache[symbol] = metadata
    return metadata


def sync_portfolio_exposures():
    db_path = resolve_database_path()
    if not os.path.exists(db_path):
        raise FileNotFoundError(f'Database not found: {db_path}')

    connection = sqlite3.connect(db_path)
    cursor = connection.cursor()
    cursor.execute("""
        SELECT profile.asset_id, profile.proxy_ticker, assets.name
        FROM asset_exposure_profiles profile
        JOIN assets ON assets.id = profile.asset_id
        WHERE profile.proxy_ticker IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM transactions
            WHERE transactions.asset_id = profile.asset_id
          )
        ORDER BY assets.name
    """)
    profiles = cursor.fetchall()
    metadata_cache = {}
    as_of = datetime.date.today().isoformat()
    successes = 0
    failures = []

    for asset_id, proxy_ticker, asset_name in profiles:
        print(f'Fetching {asset_name} exposure through {proxy_ticker}...')
        try:
            top_holdings = yf.Ticker(proxy_ticker).funds_data.top_holdings
            if top_holdings is None or top_holdings.empty:
                raise ValueError('No top holdings returned')

            rows = []
            for symbol, holding in top_holdings.head(10).iterrows():
                symbol = str(symbol)
                name = str(holding.get('Name') or symbol)
                weight_pct = float(holding['Holding Percent']) * 100
                sector, country = get_security_metadata(symbol, metadata_cache)
                rows.append((
                    asset_id,
                    symbol,
                    name,
                    weight_pct,
                    sector,
                    country,
                    f'yfinance_proxy:{proxy_ticker}',
                    as_of,
                ))

            cursor.execute(
                'DELETE FROM asset_underlying_holdings WHERE asset_id = ?',
                (asset_id,),
            )
            cursor.executemany("""
                INSERT INTO asset_underlying_holdings (
                  asset_id, constituent_symbol, constituent_name, weight_pct,
                  sector, geography, source, as_of
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, rows)
            connection.commit()
            successes += 1
            print(f'-> Stored {len(rows)} constituents.')
        except Exception as error:
            connection.rollback()
            failures.append(f'{asset_name}: {error}')
            print(f'-> Failed: {error}', file=sys.stderr)

    connection.close()
    print(f'Exposure sync completed: {successes} success, {len(failures)} failure.')
    if failures:
        print('\n'.join(failures), file=sys.stderr)
    if profiles and successes == 0:
        sys.exit(1)


if __name__ == '__main__':
    sync_portfolio_exposures()
