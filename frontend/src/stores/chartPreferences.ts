export const CHART_TIMEFRAMES = ['1m', '5m', '15m', '1H', '4H', '1D', '1M'] as const;
const STORAGE_KEY = 'zyrels-chart-preferences-v1';

export type ChartPreferences = {
  timeframe: (typeof CHART_TIMEFRAMES)[number];
  bollingerBands: boolean;
  volume: boolean;
  macd: boolean;
};

export const DEFAULT_CHART_PREFERENCES: ChartPreferences = {
  timeframe: '1D',
  bollingerBands: true,
  volume: true,
  macd: false,
};

export function readChartPreferences(): ChartPreferences {
  try {
    const saved: Partial<ChartPreferences> | null = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? 'null',
    );
    const timeframe = CHART_TIMEFRAMES.find((interval) => interval === saved?.timeframe);
    return {
      timeframe: timeframe ?? DEFAULT_CHART_PREFERENCES.timeframe,
      bollingerBands: typeof saved?.bollingerBands === 'boolean' ? saved.bollingerBands : true,
      volume: typeof saved?.volume === 'boolean' ? saved.volume : true,
      macd: typeof saved?.macd === 'boolean' ? saved.macd : false,
    };
  } catch {
    return DEFAULT_CHART_PREFERENCES;
  }
}

export function saveChartPreferences(preferences: ChartPreferences) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
}
