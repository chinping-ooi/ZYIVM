import { API_BASE_URL } from './api';

export type SignalRule = 'ema_cross' | 'ema_alignment' | 'ema_flip';

export type BacktestStrategy = {
  entry: SignalRule;
  exit: SignalRule | 'risk_only';
  fast: number;
  slow: number;
  atr_period: number;
  stop: 'fixed' | 'atr' | 'structure';
  stop_percent: number;
  atr_multiple: number;
  target: 'fixed' | 'reward_risk' | 'dynamic' | 'none';
  target_percent: number;
  reward_risk: number;
  sizing: 'cash' | 'risk';
  allocation_percent: number;
  risk_percent: number;
};

export type BacktestRequest = {
  instrument_id: number;
  provider_id: string;
  timeframe: string;
  price_basis: string;
  start: string;
  end: string;
  capital: number;
  commission_bps: number;
  spread_bps: number;
  slippage_bps: number;
  holdout_percent: number;
  validation_folds: number;
  strategy: BacktestStrategy;
};

export type BacktestMetrics = Record<string, number | null>;
export type Trade = {
  signal_time: string;
  entry_time: string;
  exit_signal_time: string | null;
  exit_time: string;
  quantity: number;
  entry_price: number;
  exit_price: number;
  commission: number;
  spread_slippage: number;
  pnl: number;
  return_percent: number;
  holding_bars: number;
  reason: 'stop' | 'target' | 'signal' | 'end_of_range';
};

export type BacktestResult = {
  strategy_version: string;
  data_fingerprint: string;
  input_bars: number;
  warmup_bars: number;
  parameters: BacktestRequest;
  metrics: BacktestMetrics;
  trades: Trade[];
  curve: { time: string; equity: number; drawdown_percent: number }[];
  bars: { time: string; open: number; high: number; low: number; close: number }[];
  validation: { name: string; start: string; end: string; metrics: BacktestMetrics }[];
};

export async function simulateBacktest(config: BacktestRequest): Promise<BacktestResult> {
  const response = await fetch(`${API_BASE_URL}/api/v1/backtesting/runs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
    signal: AbortSignal.timeout(60000),
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error?.message ?? `Backtest failed (HTTP ${response.status}).`);
  if (
    !result.metrics ||
    !Array.isArray(result.trades) ||
    !Array.isArray(result.curve) ||
    !Array.isArray(result.bars) ||
    !Array.isArray(result.validation)
  )
    throw new Error('Unexpected backtest response.');
  return result as BacktestResult;
}

export type SavedStrategy = {
  id: string;
  name: string;
  saved_at: string;
  strategy: BacktestStrategy;
};

export type SavedBacktest = {
  id: string;
  name: string;
  saved_at: string;
  result: BacktestResult;
  strategy_snapshot?: SavedStrategy;
};

type Archive = { strategies: SavedStrategy; runs: SavedBacktest };

async function archiveRequest<K extends keyof Archive, T>(
  store: K,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('zyrels-backtesting', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('strategies', { keyPath: 'id' });
      request.result.createObjectStore('runs', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(store, mode);
      const request = action(transaction.objectStore(store));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('Archive operation aborted.'));
    });
  } finally {
    database.close();
  }
}

export async function listArchive<K extends keyof Archive>(store: K): Promise<Archive[K][]> {
  const entries = (await archiveRequest(store, 'readonly', (records) =>
    records.getAll(),
  )) as Archive[K][];
  return entries.sort((left, right) => right.saved_at.localeCompare(left.saved_at));
}

export async function saveArchive<K extends keyof Archive>(store: K, entry: Archive[K]) {
  await archiveRequest(store, 'readwrite', (records) => records.add(entry));
}
