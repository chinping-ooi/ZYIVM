import type { Timeframe } from '../../constants/market';
import { DEFAULT_CHART_PREFERENCES, type ChartPreferences } from '../../stores/chartPreferences';

export const ADVANCED_CHART_SCRIPT =
  'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';

export function advancedChartOptions(
  symbol: string,
  interval: string,
  watchlist: readonly string[] = [],
  preferences: ChartPreferences = DEFAULT_CHART_PREFERENCES,
) {
  return {
    autosize: true,
    symbol,
    interval,
    timezone: 'Asia/Kuala_Lumpur',
    theme: 'light',
    style: '1',
    locale: 'en',
    allow_symbol_change: true,
    hide_side_toolbar: false,
    hide_top_toolbar: false,
    withdateranges: true,
    watchlist,
    details: true,
    hotlist: true,
    compareSymbols: [],
    studies: [
      ...(preferences.bollingerBands ? ['BB@tv-basicstudies'] : []),
      ...(preferences.macd ? ['MACD@tv-basicstudies'] : []),
    ],
    hide_volume: !preferences.volume,
    save_image: true,
    calendar: false,
    support_host: 'https://www.tradingview.com',
  } as const;
}

export const MARKET_CHARTS = [
  { label: 'US Stocks · Apple', symbol: 'NASDAQ:AAPL' },
  { label: 'Malaysia Stocks · Maybank', symbol: 'MYX:MAYBANK' },
  { label: 'Forex · EUR/USD · OANDA', symbol: 'OANDA:EURUSD' },
  { label: 'Gold · XAU/USD · OANDA', symbol: 'OANDA:XAUUSD' },
] as const;

export function widgetInterval(timeframe: string): string {
  const intervals: Record<Timeframe, string> = {
    '1m': '1',
    '5m': '5',
    '15m': '15',
    '30m': '30',
    '1H': '60',
    '2H': '120',
    '4H': '240',
    '1D': 'D',
    '1W': 'W',
    '1M': 'M',
  };
  return intervals[timeframe as Timeframe] ?? 'D';
}

/** Provider symbols are not interchangeable. Only explicit exchange/alias mappings are used. */
export function tradingViewSymbol(symbol: string, exchange?: string): string | null {
  if (symbol === '1155.KL' && (!exchange || exchange === 'XKLS')) return 'MYX:MAYBANK';
  const exchanges: Record<string, string> = {
    XNAS: 'NASDAQ',
    NASDAQ: 'NASDAQ',
    XNYS: 'NYSE',
    NYSE: 'NYSE',
    XASE: 'AMEX',
    AMEX: 'AMEX',
  };
  const prefix = exchange ? exchanges[exchange] : undefined;
  if (!prefix || !/^[A-Z][A-Z0-9.-]*$/.test(symbol)) return null;
  // TradingView uses a dot for share classes where Yahoo uses a dash (BRK-B).
  return `${prefix}:${symbol.replaceAll('-', '.')}`;
}

export const DETAIL_WIDGETS = {
  'symbol-info': { title: 'Symbol Info', script: 'embed-widget-symbol-info.js' },
  'technical-analysis': {
    title: 'Technical Analysis',
    script: 'embed-widget-technical-analysis.js',
  },
  'company-profile': { title: 'Company Profile', script: 'embed-widget-symbol-profile.js' },
  financials: { title: 'Fundamental Data', script: 'embed-widget-financials.js' },
} as const;
export type DetailWidgetKind = keyof typeof DETAIL_WIDGETS;
export type WidgetKind = 'advanced-chart' | DetailWidgetKind;

export function detailWidgetKinds(symbol: string): DetailWidgetKind[] {
  const kinds: DetailWidgetKind[] = ['symbol-info', 'technical-analysis'];
  // Explicit stock exchanges from our app mapping, not a guess based on ticker shape.
  if (['NASDAQ', 'NYSE', 'AMEX', 'MYX'].includes(symbol.split(':')[0]))
    kinds.push('company-profile', 'financials');
  return kinds;
}

export function tradingViewWidget(
  kind: WidgetKind,
  symbol: string,
  interval: string,
  watchlist?: readonly string[],
  preferences?: ChartPreferences,
) {
  if (kind === 'advanced-chart')
    return {
      title: 'Advanced Chart',
      script: ADVANCED_CHART_SCRIPT,
      options: advancedChartOptions(symbol, interval, watchlist, preferences),
    };
  const definition = DETAIL_WIDGETS[kind];
  const common = { symbol, locale: 'en', colorTheme: 'light', isTransparent: false, width: '100%' };
  let options: Record<string, unknown> = common;
  if (kind === 'technical-analysis') {
    const technicalIntervals: Record<string, string> = {
      '1': '1m',
      '5': '5m',
      '15': '15m',
      '30': '30m',
      '60': '1h',
      '120': '2h',
      '240': '4h',
      D: '1D',
      W: '1W',
      M: '1M',
    };
    options = {
      ...common,
      height: '100%',
      interval: technicalIntervals[interval] ?? '1D',
      displayMode: 'single',
      showIntervalTabs: true,
    };
  } else if (kind === 'financials')
    options = { ...common, height: '100%', displayMode: 'adaptive' };
  else if (kind === 'company-profile') options = { ...common, height: '100%' };
  return {
    title: definition.title,
    script: `https://s3.tradingview.com/external-embedding/${definition.script}`,
    options,
  };
}
