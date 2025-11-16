#!/usr/bin/env python3
"""
Script to download daily adjusted close prices for all companies (2000-2015).
Output: CSV with dates as rows and companies (tickers) as columns.
"""

import yfinance as yf
import pandas as pd
from datetime import datetime
import time

def load_tickers(csv_path='ceos_data.csv'):
    """Load unique tickers from CEO data."""
    df = pd.read_csv(csv_path)
    # Get unique tickers
    tickers = df['Ticker'].unique().tolist()
    return tickers

def download_all_daily_prices(tickers, start_date='2000-01-01', end_date='2015-12-31'):
    """
    Download daily adjusted close prices for all tickers.
    Returns a DataFrame with dates as index and tickers as columns.
    """
    print(f"📊 Downloading daily prices for {len(tickers)} tickers...")
    print(f"📅 Period: {start_date} to {end_date}\n")

    all_data = {}

    for i, ticker in enumerate(tickers, 1):
        print(f"[{i}/{len(tickers)}] {ticker}...", end=' ')

        try:
            # Download data
            stock = yf.Ticker(ticker)
            hist = stock.history(start=start_date, end=end_date)

            if not hist.empty:
                # Use adjusted close price
                all_data[ticker] = hist['Close']
                print(f"✓ {len(hist)} days")
            else:
                print("⚠️  No data")

        except Exception as e:
            print(f"❌ Error: {e}")

        # Rate limiting
        time.sleep(0.3)

    # Create DataFrame with all tickers
    df = pd.DataFrame(all_data)

    # Sort by date
    df = df.sort_index()

    return df

def main():
    print("=" * 60)
    print("Daily Stock Prices Downloader")
    print("=" * 60)
    print()

    # Load tickers
    print("📂 Loading tickers from CSV...")
    tickers = load_tickers()
    print(f"✓ Found {len(tickers)} unique tickers\n")

    # Download daily prices
    df = download_all_daily_prices(tickers)

    # Save to CSV
    output_file = 'daily_prices_2000_2015.csv'
    df.to_csv(output_file)

    print(f"\n{'=' * 60}")
    print(f"✅ Saved to {output_file}")
    print(f"📊 Shape: {df.shape[0]} days × {df.shape[1]} companies")
    print(f"📅 Date range: {df.index.min()} to {df.index.max()}")
    print(f"{'=' * 60}\n")

    # Show preview
    print("Preview (first 5 rows, first 5 columns):")
    print(df.iloc[:5, :5])

if __name__ == '__main__':
    main()
