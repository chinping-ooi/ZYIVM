import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ScreenerPage } from '../pages/ScreenerPage';
import { useScreener } from '../stores/screener';
import { useWorkspace } from '../stores/workspace';

const matched = {
  instrument_id: '1',
  symbol: 'AAPL',
  name: 'Apple',
  exchange: 'XNAS',
  market: 'us_stock',
  provider_id: 'yfinance',
  timeframe: '1D',
  price_basis: 'split_adjusted',
  as_of: '2024-01-02T05:00:00Z',
  close: 180,
  volume: 1000,
  rsi: 62,
  volatility_percent: 1.4,
  trend: 'bullish',
  ema_status: ['price_above_ema20'],
  missing: [],
  status: 'ready',
  fundamental_status: 'missing',
  fundamental_provider: null,
  fundamental_period_end: null,
  fundamental_published: null,
  fundamental_currency: null,
  fundamental_metrics: {},
};

const incomplete = {
  ...matched,
  instrument_id: '2',
  symbol: '9999.KL',
  exchange: 'XKLS',
  market: 'my_stock',
  rsi: null,
  trend: null,
  missing: ['rsi', 'trend'],
  fundamental_status: 'missing',
};

const result = {
  scope: {
    timeframe: '1D',
    indicator_period: 20,
    fundamental_as_of: '2026-12-10',
    synced_series: 2,
    evaluated_series: 2,
    matched_count: 1,
    incomplete_count: 1,
    excluded_count: 0,
    evaluated_at: '2026-12-10T04:00:00Z',
    note: 'Stored candles only.',
  },
  engine: { indicators: '1.0', ema_intelligence: '1.1', fundamentals: '1.0' },
  omitted_filters: [{ name: 'EMA Flip', reason: 'No screener threshold is written.' }],
  matched: [matched],
  incomplete: [incomplete],
};

beforeEach(() => {
  useScreener.setState(useScreener.getInitialState());
  useWorkspace.setState(useWorkspace.getInitialState());
});

afterEach(() => vi.unstubAllGlobals());

function mount() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <MemoryRouter initialEntries={['/screener']}>
        <Routes>
          <Route path="/screener" element={<ScreenerPage />} />
          <Route path="/" element={<p>Chart workspace</p>} />
          <Route path="/analysis" element={<p>Analysis series</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it('shows an empty screen until synced assets are requested', async () => {
  const request = vi.fn(async (url: string) => ({
    ok: true,
    json: async () => (String(url).endsWith('/screens') ? [] : result),
  }));
  vi.stubGlobal('fetch', request);
  mount();
  expect(
    await screen.findByText(/Screen stored series with the shared calculations/),
  ).toBeInTheDocument();
  expect(request).toHaveBeenCalledTimes(1);
  expect(String(request.mock.calls[0][0])).toContain('/screens');
});

it('shows matches, missing data, errors and opens a mapped chart', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/run')) {
        return { ok: true, json: async () => result };
      }
      if (init?.method === 'POST') {
        return {
          ok: false,
          status: 503,
          json: async () => ({
            error: { message: 'Set DATABASE_URL in the backend environment.' },
          }),
        };
      }
      return { ok: true, json: async () => [] };
    }),
  );
  mount();
  await screen.findByText('No saved screens.');
  fireEvent.click(screen.getByRole('button', { name: 'Screen synced assets · 筛选已同步资产' }));
  expect(await screen.findByText(/Synced 2/)).toBeInTheDocument();
  expect(screen.getAllByText('No statement for this symbol').length).toBeGreaterThan(0);
  expect(screen.getByText('rsi, trend')).toBeInTheDocument();
  expect(screen.getAllByRole('link', { name: 'Analysis' })[0]).toHaveAttribute(
    'href',
    '/analysis?series=1%7Cyfinance%7C1D%7Csplit_adjusted',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Open NASDAQ:AAPL chart' }));
  expect(await screen.findByText('Chart workspace')).toBeInTheDocument();
  expect(useWorkspace.getState().chartSelection).toEqual({ symbol: 'NASDAQ:AAPL', interval: 'D' });
});

it('shows the backend error without inventing rows', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      String(url).endsWith('/screens')
        ? { ok: true, json: async () => [] }
        : {
            ok: false,
            status: 503,
            json: async () => ({
              error: { message: 'Set DATABASE_URL in the backend environment.' },
            }),
          },
    ),
  );
  mount();
  fireEvent.click(
    await screen.findByRole('button', { name: 'Screen synced assets · 筛选已同步资产' }),
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Set DATABASE_URL in the backend environment.',
  );
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});
