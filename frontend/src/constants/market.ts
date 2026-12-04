export const TIMEFRAMES = ['1m', '5m', '15m', '30m', '1H', '2H', '4H', '1D', '1W', '1M'] as const;
export type Timeframe = (typeof TIMEFRAMES)[number];
export const DATE_RANGES = ['1D', '5D', '1M', '3M', '6M', 'YTD', '1Y', 'All'] as const;

export const DEFAULT_INSTRUMENT = {
  id: 'US:AAPL',
  symbol: 'AAPL',
  name: 'Apple Inc.',
  exchange: 'NASDAQ',
  currency: 'USD',
};

export const TIMEZONES = ['Asia/Kuala_Lumpur', 'America/New_York', 'UTC'] as const;
