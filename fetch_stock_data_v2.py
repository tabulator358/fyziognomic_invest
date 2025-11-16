#!/usr/bin/env python3
"""
Simplified script to fetch historical stock data from Yahoo Finance.
"""

import yfinance as yf
import pandas as pd
import json
from datetime import datetime, timedelta
import time

def load_ceos_data(csv_path='ceos_data.csv'):
    """Load CEO data from CSV file."""
    df = pd.read_csv(csv_path)
    return df

def get_price_for_date(ticker_obj, target_date, window_days=30):
    """
    Get stock price for a specific date, with a wider window.
    """
    try:
        start = target_date - timedelta(days=window_days)
        end = target_date + timedelta(days=window_days)

        hist = ticker_obj.history(start=start, end=end)

        if hist.empty:
            return None

        # Convert target_date to timezone-aware if index is timezone-aware
        target_ts = pd.Timestamp(target_date)
        if hist.index.tz is not None:
            if target_ts.tz is None:
                target_ts = target_ts.tz_localize('UTC')
        else:
            target_ts = target_ts.tz_localize(None)

        # Find closest date
        hist['date_diff'] = abs((hist.index - target_ts))
        closest_idx = hist['date_diff'].idxmin()
        price = hist.loc[closest_idx, 'Close']

        return float(price)
    except Exception as e:
        print(f"    Error: {e}")
        return None

def main():
    print("=" * 60)
    print("Yahoo Finance Stock Data Fetcher v2")
    print("=" * 60)

    # Load CEO data
    print("\n📂 Loading CEO data...")
    ceos_df = load_ceos_data()
    print(f"✓ Loaded {len(ceos_df)} CEOs\n")

    stock_data = {}
    total = len(ceos_df)

    for idx, row in ceos_df.iterrows():
        ticker_symbol = row['Ticker']
        ceo_name = row['CEO Name']
        company = row['Company']

        print(f"[{idx + 1}/{total}] {ceo_name} - {company} ({ticker_symbol})")

        # Parse dates
        start_date = pd.to_datetime(row['Start Date'])
        end_date = pd.to_datetime(row['End Date'])

        # Clamp to 2000-2015
        actual_start = max(start_date, pd.to_datetime('2000-01-01'))
        actual_end = min(end_date, pd.to_datetime('2015-12-31'))

        try:
            # Create ticker object
            ticker = yf.Ticker(ticker_symbol)

            # Get prices
            start_price = get_price_for_date(ticker, actual_start)
            time.sleep(0.1)

            end_price = get_price_for_date(ticker, actual_end)
            time.sleep(0.1)

            if start_price and end_price:
                performance = ((end_price - start_price) / start_price) * 100

                stock_data[ticker_symbol] = {
                    'startPrice': start_price,
                    'endPrice': end_price,
                    'startDate': actual_start.isoformat(),
                    'endDate': actual_end.isoformat(),
                    'performance': performance,
                    'company': company,
                    'ceo': ceo_name
                }

                print(f"  ✓ ${start_price:.2f} → ${end_price:.2f} ({performance:+.2f}%)")
            else:
                print(f"  ⚠️  Skipped - no data available")

        except Exception as e:
            print(f"  ❌ Error: {e}")

        # Rate limiting
        time.sleep(0.5)

    # Save to JSON
    output_file = 'stock_data_cache.json'
    with open(output_file, 'w') as f:
        json.dump(stock_data, f, indent=2)

    print(f"\n{'=' * 60}")
    print(f"✅ Saved {len(stock_data)} stocks to {output_file}")
    print(f"{'=' * 60}\n")

if __name__ == '__main__':
    main()
