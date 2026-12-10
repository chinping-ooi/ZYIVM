import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { PredictionPage } from '../pages/PredictionPage';
import { usePrediction } from '../stores/prediction';

const storedSeries = [
  {
    instrument_id: '1',
    symbol: 'AAPL',
    name: 'Apple',
    exchange: 'XNAS',
    currency: 'USD',
    provider_id: 'yfinance',
    timeframe: '1D',
    price_basis: 'split_adjusted',
    first_time: '2020-01-01T00:00:00Z',
    last_time: '2024-01-02T00:00:00Z',
    updated_at: '2024-01-02T00:00:00Z',
    candle_count: 40,
  },
];

const run = {
  id: 9,
  model_version: 'historical-frequency-1.0',
  target: 'price_direction',
  horizon_bars: 5,
  instrument_id: 1,
  symbol: 'AAPL',
  exchange: 'XNAS',
  provider_id: 'yfinance',
  timeframe: '1D',
  price_basis: 'split_adjusted',
  dataset_version: 'abc:40:2024-01-02T00:00:00+00:00',
  candle_count: 40,
  metrics: {
    folds: [
      {
        fold: 1,
        train_labels: 5,
        test_labels: 5,
        ties: 0,
        accuracy: 0.4,
        frequency_brier: 0.8,
        frequency: { up: 0.2, down: 0.3, neutral: 0.5 },
        sufficient: true,
        warning: null,
      },
    ],
    test_labels: 5,
    pending: 1,
    evaluated: 5,
    sample_warning: null,
    probability_note: 'Historical class frequencies are not calibrated probabilities.',
    omitted_targets: [{ name: 'Breakout', reason: 'No label rule is specified.' }],
  },
  created_at: '2024-01-02T00:00:00Z',
  predictions: [
    {
      id: 1,
      as_of: '2024-01-02T00:00:00Z',
      predicted_class: 'neutral',
      historical_frequency: { up: 0, down: 0, neutral: 1 },
      probability: null,
      probability_status: 'not_calibrated',
      evaluation_status: 'pending',
      fold: null,
      actual_class: null,
      correct: null,
    },
  ],
};

afterEach(() => {
  usePrediction.setState({
    draft: {
      seriesKey: '',
      target: 'price_direction',
      horizonBars: '',
      minTrainLabels: '',
      testBars: '',
      outcomeTarget: '2',
      maximumBars: '30',
      minimumSeparation: '0',
      strictOrder: false,
    },
  });
  vi.unstubAllGlobals();
});

function mount() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <MemoryRouter>
        <PredictionPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it('shows an empty state and keeps prediction disabled without stored candles', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => [] })),
  );
  mount();
  expect(await screen.findByText(/No stored candles/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Run prediction · 运行预测' })).toBeDisabled();
});

it('shows the backend error without a result table', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: false,
      status: 503,
      json: async () => ({
        error: { message: 'Set DATABASE_URL in the backend environment.' },
      }),
    })),
  );
  mount();
  const messages = await screen.findAllByText('Set DATABASE_URL in the backend environment.');
  expect(messages.length).toBeGreaterThan(0);
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});

it('records a frequency and does not present it as a probability', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/market/series'))
        return { ok: true, json: async () => storedSeries };
      if (init?.method === 'POST') return { ok: true, json: async () => run };
      return { ok: true, json: async () => [] };
    }),
  );
  mount();
  expect(await screen.findByRole('option', { name: /AAPL/ })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/Stored series/), {
    target: { value: '1|yfinance|1D|split_adjusted' },
  });
  fireEvent.change(screen.getByLabelText(/Horizon bars/), { target: { value: '5' } });
  fireEvent.change(screen.getByLabelText(/Minimum training labels/), { target: { value: '5' } });
  fireEvent.change(screen.getByLabelText(/Test bars per fold/), { target: { value: '5' } });
  expect(screen.getByRole('button', { name: 'Run prediction · 运行预测' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Run prediction · 运行预测' }));
  expect(await screen.findByText(/not calibrated probabilities/)).toBeInTheDocument();
  expect(screen.getByText('Not calibrated')).toBeInTheDocument();
  expect(screen.getByText(/neutral 100%/)).toBeInTheDocument();
  expect(screen.getByText('Breakout. No label rule is specified.')).toBeInTheDocument();
});
