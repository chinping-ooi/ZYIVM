import { API_BASE_URL } from './api';

export type PredictionTarget = 'price_direction' | 'ema_flip_success';

export type PredictionRequest = {
  instrument_id: number;
  provider_id: string;
  timeframe: string;
  price_basis: string;
  target: PredictionTarget;
  horizon_bars: number;
  min_train_labels: number;
  test_bars: number;
  maximum_bars?: number;
  strict_order?: boolean;
  minimum_separation?: number;
  outcome_target?: number;
};

export type FoldMetric = {
  fold: number;
  train_labels: number;
  test_labels: number;
  ties: number;
  accuracy: number | null;
  frequency_brier: number | null;
  frequency: Record<string, number>;
  sufficient: boolean;
  warning: string | null;
};

export type PredictionPoint = {
  id: number;
  as_of: string;
  predicted_class: string | null;
  historical_frequency: Record<string, number>;
  probability: number | null;
  probability_status: 'not_calibrated' | 'calibrated';
  evaluation_status: 'pending' | 'evaluated' | 'unavailable';
  fold: number | null;
  actual_class: string | null;
  correct: boolean | null;
};

export type PredictionRun = {
  id: number;
  model_version: string;
  target: PredictionTarget;
  horizon_bars: number;
  instrument_id: number;
  symbol: string | null;
  exchange: string | null;
  provider_id: string;
  timeframe: string;
  price_basis: string;
  dataset_version: string;
  candle_count: number;
  metrics: {
    folds: FoldMetric[];
    test_labels: number;
    pending: number;
    evaluated: number;
    sample_warning: string | null;
    probability_note: string;
    omitted_targets: { name: string; reason: string }[];
  };
  created_at: string;
  predictions: PredictionPoint[];
};

export type RunSummary = {
  id: number;
  model_version: string;
  target: PredictionTarget;
  horizon_bars: number;
  symbol: string | null;
  exchange: string | null;
  provider_id: string;
  timeframe: string;
  price_basis: string;
  created_at: string;
  test_labels: number;
  pending: number;
  sample_warning: string | null;
  probability_note: string;
};

async function predictionRequest(path: string, init?: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1/predictions${path}`, {
      ...init,
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
      signal: AbortSignal.timeout(120000),
    });
  } catch {
    throw new Error('Prediction request could not finish.');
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

function isPoint(value: unknown): value is PredictionPoint {
  if (!value || typeof value !== 'object') return false;
  const point = value as PredictionPoint;
  return (
    typeof point.id === 'number' &&
    typeof point.as_of === 'string' &&
    (point.probability === null || typeof point.probability === 'number') &&
    (point.probability_status === 'not_calibrated' || point.probability_status === 'calibrated') &&
    (point.evaluation_status === 'pending' ||
      point.evaluation_status === 'evaluated' ||
      point.evaluation_status === 'unavailable')
  );
}

function isRun(value: unknown): value is PredictionRun {
  if (!value || typeof value !== 'object') return false;
  const run = value as PredictionRun;
  return (
    typeof run.id === 'number' &&
    typeof run.model_version === 'string' &&
    typeof run.metrics?.probability_note === 'string' &&
    Array.isArray(run.metrics.folds) &&
    Array.isArray(run.metrics.omitted_targets) &&
    Array.isArray(run.predictions) &&
    run.predictions.every(isPoint)
  );
}

function isSummary(value: unknown): value is RunSummary {
  if (!value || typeof value !== 'object') return false;
  const run = value as RunSummary;
  return (
    typeof run.id === 'number' &&
    typeof run.model_version === 'string' &&
    typeof run.created_at === 'string' &&
    typeof run.probability_note === 'string'
  );
}

export async function runPrediction(body: PredictionRequest): Promise<PredictionRun> {
  const result = await predictionRequest('/runs', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  if (!isRun(result)) throw new Error('Unexpected prediction response.');
  return result;
}

export async function fetchPredictionRuns(): Promise<RunSummary[]> {
  const result = await predictionRequest('/runs');
  if (!Array.isArray(result) || !result.every(isSummary)) {
    throw new Error('Unexpected prediction response.');
  }
  return result;
}

export async function evaluatePrediction(runId: number): Promise<PredictionRun> {
  const result = await predictionRequest(`/runs/${runId}/evaluate`, { method: 'POST' });
  if (!isRun(result)) throw new Error('Unexpected prediction response.');
  return result;
}
