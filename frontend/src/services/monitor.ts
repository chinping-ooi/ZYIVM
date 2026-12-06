import { API_BASE_URL } from './api';
import type { StoredSeries } from './market';

export type Selection = Pick<
  StoredSeries,
  'instrument_id' | 'provider_id' | 'timeframe' | 'price_basis'
>;
export type WatchItem = Selection & {
  id: number;
  symbol: string;
  name: string;
  last_close: string | null;
  last_time: string | null;
  change?: string | null;
  change_percent?: string | null;
};

async function monitorRequest<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(API_BASE_URL + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const value = await response.json();
  if (!response.ok) throw new Error(value?.error?.message ?? 'Watchlist request failed.');
  return value as T;
}
export async function readWatchlistSymbols(): Promise<string[]> {
  const symbols = await monitorRequest<unknown>('/api/v1/monitor/watchlist/symbols');
  if (
    !Array.isArray(symbols) ||
    !symbols.every((symbol) => typeof symbol === 'string' && /^[^:\s]+:[^:\s]+$/.test(symbol))
  ) {
    throw new Error('Watchlist symbols response is invalid.');
  }
  return symbols;
}

export const readWatchlist = () => monitorRequest<WatchItem[]>('/api/v1/monitor/watchlist');
export const addWatchlist = (body: Selection) =>
  monitorRequest('/api/v1/monitor/watchlist', 'POST', body);
export const removeWatchlist = (id: number) =>
  monitorRequest('/api/v1/monitor/watchlist/' + id, 'DELETE');
export const selection = (series: StoredSeries): Selection => ({
  instrument_id: series.instrument_id,
  provider_id: series.provider_id,
  timeframe: series.timeframe,
  price_basis: series.price_basis,
});
