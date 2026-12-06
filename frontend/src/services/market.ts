import { API_BASE_URL } from './api';

export type DataResult = {
  timeframe?: string;
  price_basis?: string;
  source_timeframe?: string;
  instrument_id: string;
  provider_id: string;
  received: number;
  written: number;
  failed?: number;
  duplicates?: number;
  issues?: string[];
};

export type DataJob = {
  id: number;
  kind: string;
  symbol: string;
  source: string;
  state: 'running' | 'succeeded' | 'failed';
  started_at: string;
  finished_at: string | null;
  code: string | null;
  message: string | null;
  result: DataResult | null;
};

async function marketRequest(path: string, init?: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1/market${path}`, {
      ...init,
      signal: AbortSignal.timeout(init?.method === 'POST' ? 180000 : 15000),
    });
  } catch {
    throw new Error('Request could not finish. Refresh operation history before retrying.');
  }
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body?.error?.message ?? `Backend returned HTTP ${response.status}.`);
  }
  return body;
}

function isDataResult(value: unknown): value is DataResult {
  if (!value || typeof value !== 'object') return false;
  const result = value as Record<string, unknown>;
  return (
    typeof result.instrument_id === 'string' &&
    typeof result.provider_id === 'string' &&
    typeof result.received === 'number' &&
    typeof result.written === 'number' &&
    (result.issues === undefined ||
      (Array.isArray(result.issues) && result.issues.every((issue) => typeof issue === 'string')))
  );
}

export async function syncDaily(body: {
  market?: 'US' | 'MY';
  timeframe?: string;
  symbol: string;
  start: string;
  end: string;
}): Promise<DataResult> {
  const path = body.start ? '/sync/yfinance/history' : '/sync/yfinance/incremental';
  const payload = body.start
    ? body
    : {
        symbol: body.symbol,
        end: body.end,
        market: body.market ?? 'US',
        timeframe: body.timeframe ?? '1D',
      };
  const result = await marketRequest(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!isDataResult(result)) throw new Error('Unexpected sync response.');
  return result;
}

export async function importHistory(body: FormData): Promise<DataResult> {
  const result = await marketRequest('/imports', { method: 'POST', body });
  if (!isDataResult(result)) throw new Error('Unexpected import response.');
  return result;
}

export async function fetchJobs(): Promise<DataJob[]> {
  const result = await marketRequest('/jobs');
  if (
    !Array.isArray(result) ||
    !result.every(
      (job) =>
        job &&
        typeof job.id === 'number' &&
        typeof job.symbol === 'string' &&
        typeof job.source === 'string' &&
        typeof job.started_at === 'string' &&
        (job.message === null || typeof job.message === 'string') &&
        (job.result === null || isDataResult(job.result)) &&
        ['running', 'succeeded', 'failed'].includes(job.state),
    )
  )
    throw new Error('Unexpected operation history response.');
  return result as DataJob[];
}

export type StoredSeries = {
  instrument_id: string;
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  provider_id: string;
  timeframe: string;
  price_basis: string;
  first_time: string;
  last_time: string;
  updated_at: string;
  candle_count: number;
};

export type MarketCandle = {
  instrument_id: string;
  provider_id: string;
  timeframe: string;
  price_basis: string;
  open_time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number | null;
  is_closed: boolean;
};

export function seriesKey(
  series: Pick<StoredSeries, 'instrument_id' | 'provider_id' | 'timeframe' | 'price_basis'>,
): string {
  return [series.instrument_id, series.provider_id, series.timeframe, series.price_basis].join('|');
}

export async function fetchStoredSeries(): Promise<StoredSeries[]> {
  const result = await marketRequest('/series');
  if (
    !Array.isArray(result) ||
    !result.every(
      (row) =>
        row &&
        [
          'instrument_id',
          'symbol',
          'name',
          'exchange',
          'currency',
          'provider_id',
          'timeframe',
          'price_basis',
          'first_time',
          'last_time',
          'updated_at',
        ].every((key) => typeof row[key] === 'string') &&
        typeof row.candle_count === 'number' &&
        Number.isFinite(Date.parse(row.first_time)) &&
        Number.isFinite(Date.parse(row.last_time)),
    )
  )
    throw new Error('Unexpected stored series response.');
  return result as StoredSeries[];
}

function numericValue(value: unknown): number {
  if (
    (typeof value !== 'string' && typeof value !== 'number') ||
    (typeof value === 'string' && value.trim() === '') ||
    !Number.isFinite(Number(value))
  ) {
    throw new Error('Invalid numeric candle value.');
  }
  return Number(value);
}

export async function fetchCandles(
  series: StoredSeries,
  end?: string,
  limit = 10000,
): Promise<MarketCandle[]> {
  const params = new URLSearchParams({
    provider: series.provider_id,
    timeframe: series.timeframe,
    price_basis: series.price_basis,
    start: series.first_time,
    end: end ?? new Date(Date.parse(series.last_time) + 1).toISOString(),
    limit: String(limit),
    latest: 'true',
  });
  const result = await marketRequest(`/instruments/${series.instrument_id}/candles?${params}`);
  if (!Array.isArray(result)) throw new Error('Unexpected candle response.');
  let previous = -Infinity;
  return result.map((row) => {
    const time = Date.parse(row.open_time);
    const values = ['open', 'high', 'low', 'close'].map((key) => numericValue(row[key]));
    if (
      row.instrument_id !== series.instrument_id ||
      row.provider_id !== series.provider_id ||
      row.timeframe !== series.timeframe ||
      row.price_basis !== series.price_basis ||
      !Number.isFinite(time) ||
      time <= previous ||
      values.some((value) => !Number.isFinite(value)) ||
      Math.min(values[0], values[3]) < values[2] ||
      Math.max(values[0], values[3]) > values[1]
    ) {
      throw new Error('Candle data failed validation.');
    }
    previous = time;
    const volume = row.volume === null ? null : numericValue(row.volume);
    if (volume !== null && (!Number.isFinite(volume) || volume < 0))
      throw new Error('Invalid candle volume.');
    return {
      ...row,
      open: values[0],
      high: values[1],
      low: values[2],
      close: values[3],
      volume,
    } as MarketCandle;
  });
}

export type StockSearchResult = {
  instrument_id: string;
  provider_symbol: string;
  name: string;
  exchange: string;
  currency: string;
};
export async function searchStocks(
  query: string,
  market: 'US' | 'MY',
): Promise<StockSearchResult[]> {
  const params = new URLSearchParams({ query, market });
  const result = await marketRequest('/providers/yfinance/search?' + params);
  if (
    !Array.isArray(result) ||
    !result.every(
      (item) =>
        item &&
        typeof item.provider_symbol === 'string' &&
        typeof item.name === 'string' &&
        typeof item.exchange === 'string' &&
        typeof item.currency === 'string',
    )
  ) {
    throw new Error('Unexpected stock search response.');
  }
  return result as StockSearchResult[];
}

export function recentStockRequest(symbol: string, exchange: string, timeframe: string) {
  const days =
    timeframe === '1m'
      ? 5
      : ['5m', '15m', '30m'].includes(timeframe) ||
          (exchange === 'XKLS' && ['1H', '2H', '4H'].includes(timeframe))
        ? 30
        : timeframe === '1W'
          ? 365 * 5
          : timeframe === '1M'
            ? 365 * 10
            : 365;
  const today = new Date();
  const start = new Date(today.getTime() - days * 86400000).toISOString().slice(0, 10);
  const end = new Date(today.getTime() + 86400000).toISOString().slice(0, 10);
  return {
    symbol,
    market: (exchange === 'XKLS' ? 'MY' : 'US') as 'MY' | 'US',
    timeframe,
    start,
    end,
  };
}

export type MarketSession = {
  exchange: string;
  state: 'open' | 'closed' | 'break' | 'unavailable';
  as_of: string;
  next_transition: string | null;
  timezone: string | null;
  scheduled_only: true;
};
export async function fetchSession(exchange: string): Promise<MarketSession> {
  return (await marketRequest('/session?' + new URLSearchParams({ exchange }))) as MarketSession;
}

type EmaIntelligence = {
  alignment: 'bullish' | 'bearish' | 'mixed' | null;
  crossed_above: number[];
  crossed_below: number[];
  slopes: Record<string, number | null>;
  slopes_percent: Record<string, number | null>;
  slope_lookback: number;
  distance_first: number;
  distance_second: number;
  distance_price: number | null;
  distance_percent: number | null;
  spread_percent: number | null;
  close_to_ema20_percent: number | null;
};
type ConfirmedSwing = {
  side: 'high' | 'low';
  label: 'H' | 'HH' | 'LH' | 'L' | 'HL' | 'LL';
  pivot_open_time: string;
  price: string;
};

type StructurePoint = {
  support: number | null;
  resistance: number | null;
  support_line: number | null;
  resistance_line: number | null;
  direction: string | null;
  events: string[];
};
type EmaFlipPoint = {
  state: string;
  direction: string | null;
  crossed: number[];
  age: number | null;
  conditions: string[];
  outcomes: boolean[];
};
export type IndicatorPoint = {
  open_time: string;
  ema_intelligence?: EmaIntelligence;
  confirmed_swings?: ConfirmedSwing[];
  structure?: StructurePoint;
  ema_flip?: EmaFlipPoint;
  patterns?: string[];
  regimes?: string[];
  higher_alignment?: string | null;
} & Record<
  string,
  | number
  | string
  | EmaIntelligence
  | ConfirmedSwing[]
  | StructurePoint
  | EmaFlipPoint
  | string[]
  | null
  | undefined
>;
type FlipStatistics = {
  outcome_bars: number;
  target_percent: number;
  evaluated: number;
  pending: number;
  unavailable: number;
  successful: number;
  success_rate_percent: number | null;
};

export async function fetchIndicators(
  series: StoredSeries,
  comparisonTimeframe?: string,
): Promise<{ points: IndicatorPoint[]; flipStatistics: FlipStatistics }> {
  const params = new URLSearchParams({
    provider: series.provider_id,
    timeframe: series.timeframe,
    price_basis: series.price_basis,
    start: series.first_time,
    end: new Date(Date.parse(series.last_time) + 1).toISOString(),
    period: '20',
  });
  if (comparisonTimeframe) params.set('comparison_timeframe', comparisonTimeframe);
  const result = await marketRequest(`/instruments/${series.instrument_id}/indicators?${params}`);
  if (!result || typeof result !== 'object') throw new Error('Invalid indicator response.');
  const value = result as Record<string, unknown>;
  if (
    value.provider_id !== series.provider_id ||
    value.timeframe !== series.timeframe ||
    value.price_basis !== series.price_basis ||
    (comparisonTimeframe && value.comparison_timeframe !== comparisonTimeframe) ||
    !Array.isArray(value.points)
  )
    throw new Error('Indicator provenance does not match the selected research series.');
  const stats = value.flip_statistics as Record<string, unknown> | undefined;
  if (
    !stats ||
    ['outcome_bars', 'target_percent', 'evaluated', 'pending', 'unavailable', 'successful'].some(
      (key) => typeof stats[key] !== 'number' || !Number.isFinite(stats[key]),
    ) ||
    (stats.success_rate_percent !== null &&
      (typeof stats.success_rate_percent !== 'number' ||
        !Number.isFinite(stats.success_rate_percent)))
  ) {
    throw new Error('Invalid EMA Flip statistics.');
  }
  const keys = ['ema_20', 'ema_50', 'ema_100', 'ema_200', 'bb_basis', 'bb_upper', 'bb_lower'];
  let previous = -Infinity;
  const points = value.points.map((point: IndicatorPoint) => {
    const time = Date.parse(point.open_time);
    if (
      !Number.isFinite(time) ||
      time <= previous ||
      keys.some(
        (key) =>
          point[key] !== null && (typeof point[key] !== 'number' || !Number.isFinite(point[key])),
      )
    )
      throw new Error('Invalid indicator values.');
    if (
      point.confirmed_swings !== undefined &&
      (!Array.isArray(point.confirmed_swings) ||
        point.confirmed_swings.some(
          (swing) =>
            !swing ||
            !(
              swing.side === 'high'
                ? ['H', 'HH', 'LH']
                : swing.side === 'low'
                  ? ['L', 'HL', 'LL']
                  : []
            ).includes(swing.label) ||
            !(Date.parse(swing.pivot_open_time) < time) ||
            typeof swing.price !== 'string' ||
            !swing.price.trim() ||
            !Number.isFinite(Number(swing.price)),
        ))
    )
      throw new Error('Invalid confirmed swing data.');
    previous = time;
    return point;
  });
  return { points, flipStatistics: stats as FlipStatistics };
}
