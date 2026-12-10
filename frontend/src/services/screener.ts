import { TIMEFRAMES, type Timeframe } from '../constants/market';
import { API_BASE_URL } from './api';

export type ScreenFilters = {
  timeframe: Timeframe;
  market: 'us_stock' | 'my_stock' | 'other' | null;
  exchange: string | null;
  provider_id: string | null;
  price_basis: string | null;
  query: string;
  trend: 'bullish' | 'bearish' | 'mixed' | null;
  ema_status: 'price_above_ema20' | 'price_below_ema20' | 'crossed_above' | 'crossed_below' | null;
  rsi_min: number | null;
  rsi_max: number | null;
  price_min: number | null;
  price_max: number | null;
  volume_min: number | null;
  volume_max: number | null;
  volatility_min: number | null;
  volatility_max: number | null;
  market_cap_min: number | null;
  market_cap_max: number | null;
  pe_min: number | null;
  pe_max: number | null;
  pb_min: number | null;
  pb_max: number | null;
  ps_min: number | null;
  ps_max: number | null;
  revenue_growth_min: number | null;
  revenue_growth_max: number | null;
  profit_margin_min: number | null;
  profit_margin_max: number | null;
  roe_min: number | null;
  roe_max: number | null;
  debt_to_equity_min: number | null;
  debt_to_equity_max: number | null;
  fundamental_as_of: string | null;
  indicator_period: number;
  sort: 'symbol' | 'close' | 'rsi' | 'volume' | 'volatility' | 'as_of';
  descending: boolean;
};

export const defaultScreenFilters: ScreenFilters = {
  timeframe: '1D',
  market: null,
  exchange: null,
  provider_id: null,
  price_basis: null,
  query: '',
  trend: null,
  ema_status: null,
  rsi_min: null,
  rsi_max: null,
  price_min: null,
  price_max: null,
  volume_min: null,
  volume_max: null,
  volatility_min: null,
  volatility_max: null,
  market_cap_min: null,
  market_cap_max: null,
  pe_min: null,
  pe_max: null,
  pb_min: null,
  pb_max: null,
  ps_min: null,
  ps_max: null,
  revenue_growth_min: null,
  revenue_growth_max: null,
  profit_margin_min: null,
  profit_margin_max: null,
  roe_min: null,
  roe_max: null,
  debt_to_equity_min: null,
  debt_to_equity_max: null,
  fundamental_as_of: null,
  indicator_period: 20,
  sort: 'symbol',
  descending: false,
};

const PRICE_BASES = [
  'raw',
  'split_adjusted',
  'total_return_adjusted',
  'bid',
  'ask',
  'mid',
] as const;
const NUMBER_FIELDS = [
  'rsi_min',
  'rsi_max',
  'price_min',
  'price_max',
  'volume_min',
  'volume_max',
  'volatility_min',
  'volatility_max',
  'market_cap_min',
  'market_cap_max',
  'pe_min',
  'pe_max',
  'pb_min',
  'pb_max',
  'ps_min',
  'ps_max',
  'revenue_growth_min',
  'revenue_growth_max',
  'profit_margin_min',
  'profit_margin_max',
  'roe_min',
  'roe_max',
  'debt_to_equity_min',
  'debt_to_equity_max',
] as const;

function oneOf(value: unknown, allowed: readonly string[]): boolean {
  return value === null || (typeof value === 'string' && allowed.includes(value));
}

function optionalNumber(value: unknown): boolean {
  return value === null || (typeof value === 'number' && Number.isFinite(value));
}

export function isScreenFilters(value: unknown): value is ScreenFilters {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return (
    oneOf(row.timeframe, TIMEFRAMES) &&
    row.timeframe !== null &&
    oneOf(row.market, ['us_stock', 'my_stock', 'other']) &&
    (row.exchange === null || typeof row.exchange === 'string') &&
    (row.provider_id === null || typeof row.provider_id === 'string') &&
    oneOf(row.price_basis, PRICE_BASES) &&
    typeof row.query === 'string' &&
    oneOf(row.trend, ['bullish', 'bearish', 'mixed']) &&
    oneOf(row.ema_status, [
      'price_above_ema20',
      'price_below_ema20',
      'crossed_above',
      'crossed_below',
    ]) &&
    NUMBER_FIELDS.every((key) => optionalNumber(row[key])) &&
    (row.fundamental_as_of === null ||
      (typeof row.fundamental_as_of === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(row.fundamental_as_of))) &&
    typeof row.indicator_period === 'number' &&
    Number.isInteger(row.indicator_period) &&
    oneOf(row.sort, ['symbol', 'close', 'rsi', 'volume', 'volatility', 'as_of']) &&
    row.sort !== null &&
    typeof row.descending === 'boolean'
  );
}

export type ScreenRow = {
  instrument_id: string;
  symbol: string;
  name: string;
  exchange: string;
  market: string;
  provider_id: string;
  timeframe: string;
  price_basis: string;
  as_of: string | null;
  close: number | null;
  volume: number | null;
  rsi: number | null;
  volatility_percent: number | null;
  trend: string | null;
  ema_status: string[];
  missing: string[];
  status: string;
  fundamental_status: string;
  fundamental_provider: string | null;
  fundamental_period_end: string | null;
  fundamental_published: string | null;
  fundamental_currency: string | null;
  fundamental_metrics: Record<string, number | null>;
};

export type OmittedFilter = { name: string; reason: string };

export type ScreenResult = {
  scope: {
    timeframe: string;
    indicator_period: number;
    fundamental_as_of: string;
    synced_series: number;
    evaluated_series: number;
    matched_count: number;
    incomplete_count: number;
    excluded_count: number;
    evaluated_at: string;
    note: string;
  };
  engine: { indicators: string; ema_intelligence: string; fundamentals: string };
  omitted_filters: OmittedFilter[];
  matched: ScreenRow[];
  incomplete: ScreenRow[];
};

export type SavedScreen = {
  name: string;
  filters: ScreenFilters | null;
  valid: boolean;
  created_at: string;
  updated_at: string;
};

function isRow(value: unknown): value is ScreenRow {
  if (!value || typeof value !== 'object') return false;
  const row = value as ScreenRow;
  return (
    typeof row.instrument_id === 'string' &&
    typeof row.symbol === 'string' &&
    typeof row.exchange === 'string' &&
    typeof row.provider_id === 'string' &&
    typeof row.timeframe === 'string' &&
    typeof row.price_basis === 'string' &&
    Array.isArray(row.ema_status) &&
    Array.isArray(row.missing) &&
    typeof row.fundamental_status === 'string' &&
    !!row.fundamental_metrics &&
    typeof row.fundamental_metrics === 'object'
  );
}

function isScreenResult(value: unknown): value is ScreenResult {
  if (!value || typeof value !== 'object') return false;
  const result = value as ScreenResult;
  return (
    !!result.scope &&
    typeof result.scope.synced_series === 'number' &&
    typeof result.scope.fundamental_as_of === 'string' &&
    Array.isArray(result.matched) &&
    result.matched.every(isRow) &&
    Array.isArray(result.incomplete) &&
    result.incomplete.every(isRow) &&
    Array.isArray(result.omitted_filters)
  );
}

async function screenerRequest(path: string, init?: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1/screener${path}`, {
      ...init,
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
      signal: AbortSignal.timeout(120000),
    });
  } catch {
    throw new Error('Screener request could not finish.');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      body &&
      typeof body === 'object' &&
      'error' in body &&
      body.error &&
      typeof body.error === 'object' &&
      'message' in body.error &&
      typeof body.error.message === 'string'
        ? body.error.message
        : `Backend returned HTTP ${response.status}.`;
    throw new Error(message);
  }
  return body;
}

export async function runScreen(filters: ScreenFilters): Promise<ScreenResult> {
  const result = await screenerRequest('/run', {
    method: 'POST',
    body: JSON.stringify(filters),
  });
  if (!isScreenResult(result)) throw new Error('Unexpected screener response.');
  return result;
}

export async function fetchSavedScreens(): Promise<SavedScreen[]> {
  const result = await screenerRequest('/screens');
  if (!Array.isArray(result)) throw new Error('Unexpected saved-screen response.');
  return result.flatMap((row) => {
    if (!row || typeof row !== 'object') return [];
    const screen = row as SavedScreen;
    if (typeof screen.name !== 'string' || typeof screen.valid !== 'boolean') return [];
    if (screen.valid && !isScreenFilters(screen.filters)) return [];
    return [screen];
  });
}

export async function saveScreen(name: string, filters: ScreenFilters): Promise<SavedScreen> {
  const result = await screenerRequest('/screens', {
    method: 'PUT',
    body: JSON.stringify({ name, filters }),
  });
  if (!result || typeof result !== 'object') throw new Error('Unexpected saved-screen response.');
  return result as SavedScreen;
}

export async function deleteScreen(name: string): Promise<void> {
  await screenerRequest(`/screens/${encodeURIComponent(name)}`, { method: 'DELETE' });
}

export function filterRangeError(filters: ScreenFilters): string | null {
  const pairs: [number | null, number | null, string][] = [
    [filters.rsi_min, filters.rsi_max, 'RSI'],
    [filters.price_min, filters.price_max, 'Price'],
    [filters.volume_min, filters.volume_max, 'Volume'],
    [filters.volatility_min, filters.volatility_max, 'Volatility'],
    [filters.market_cap_min, filters.market_cap_max, 'Market cap'],
    [filters.pe_min, filters.pe_max, 'P/E'],
    [filters.pb_min, filters.pb_max, 'P/B'],
    [filters.ps_min, filters.ps_max, 'P/S'],
    [filters.revenue_growth_min, filters.revenue_growth_max, 'Revenue growth'],
    [filters.profit_margin_min, filters.profit_margin_max, 'Profit margin'],
    [filters.roe_min, filters.roe_max, 'ROE'],
    [filters.debt_to_equity_min, filters.debt_to_equity_max, 'Debt/equity'],
  ];
  const invalid = pairs.find(([low, high]) => low != null && high != null && low > high);
  return invalid ? `${invalid[2]} minimum cannot exceed its maximum.` : null;
}
