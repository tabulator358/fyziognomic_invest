#!/usr/bin/env python3
"""
Script to fetch historical stock data from Yahoo Finance for all CEOs.
This creates a cache file that the web app can use directly.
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

def get_closest_price(ticker, target_date, window_days=7):
    """
    Get the closest available stock price to the target date.
    Looks within a window of days before and after the target date.
    """
    try:
        start_date = target_date - timedelta(days=window_days)
        end_date = target_date + timedelta(days=window_days)

        # Download data
        data = yf.download(ticker, start=start_date, end=end_date, progress=False)

        if data.empty:
            print(f"  ⚠️  No data found for {ticker} around {target_date.date()}")
            return None

        # Get the closing price closest to target date
        # Convert target_date to timezone-naive for comparison
        target_ts = pd.Timestamp(target_date).tz_localize(None)

        # Find closest date - use abs on Series, not Index
        time_diffs = (data.index - target_ts).to_series().abs()
        closest_idx = time_diffs.argmin()
        closest_price = data['Close'].iloc[closest_idx]
        actual_date = data.index[closest_idx]

        print(f"  ✓ {ticker} on {actual_date.date()}: ${closest_price:.2f}")
        return float(closest_price)

    except Exception as e:
        print(f"  ❌ Error fetching {ticker}: {str(e)}")
        return None

def fetch_all_stock_data(ceos_df):
    """Fetch stock data for all CEOs."""
    stock_data = {}

    total = len(ceos_df)

    for idx, row in ceos_df.iterrows():
        ticker = row['Ticker']
        start_date_str = row['Start Date']
        end_date_str = row['End Date']
        ceo_name = row['CEO Name']
        company = row['Company']

        print(f"\n[{idx + 1}/{total}] Processing {ceo_name} - {company} ({ticker})")

        # Parse dates
        start_date = pd.to_datetime(start_date_str)
        end_date = pd.to_datetime(end_date_str)

        # Clamp to 2000-2015 range
        actual_start = max(start_date, pd.to_datetime('2000-01-01'))
        actual_end = min(end_date, pd.to_datetime('2015-12-31'))

        print(f"  Period: {actual_start.date()} to {actual_end.date()}")

        # Get prices
        start_price = get_closest_price(ticker, actual_start)

        # Small delay to avoid rate limiting
        time.sleep(0.2)

        end_price = get_closest_price(ticker, actual_end)

        if start_price and end_price:
            performance = ((end_price - start_price) / start_price) * 100

            stock_data[ticker] = {
                'startPrice': start_price,
                'endPrice': end_price,
                'startDate': actual_start.isoformat(),
                'endDate': actual_end.isoformat(),
                'performance': performance,
                'company': company,
                'ceo': ceo_name
            }

            print(f"  📊 Performance: {performance:+.2f}%")
        else:
            print(f"  ⚠️  Skipping {ticker} - incomplete data")

        # Delay between stocks
        time.sleep(0.5)

    return stock_data

def save_to_json(stock_data, output_path='stock_data_cache.json'):
    """Save stock data to JSON file."""
    with open(output_path, 'w') as f:
        json.dump(stock_data, f, indent=2)
    print(f"\n✅ Data saved to {output_path}")
    print(f"📊 Total stocks processed: {len(stock_data)}")

def main():
    print("=" * 60)
    print("Yahoo Finance Stock Data Fetcher")
    print("=" * 60)

    # Load CEO data
    print("\n📂 Loading CEO data from CSV...")
    ceos_df = load_ceos_data()
    print(f"✓ Loaded {len(ceos_df)} CEOs")

    # Fetch stock data
    print("\n🌐 Fetching stock data from Yahoo Finance...")
    stock_data = fetch_all_stock_data(ceos_df)

    # Save to JSON
    save_to_json(stock_data)

    print("\n" + "=" * 60)
    print("✅ DONE! You can now use stock_data_cache.json in your app")
    print("=" * 60)

if __name__ == '__main__':
    main()
