import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WorkspacePage } from '../pages/WorkspacePage';
import { useWorkspace } from '../stores/workspace';

vi.mock('../components/chart/TradingViewChart', () => ({
  TradingViewChart: ({ symbol, interval }: { symbol: string; interval: string }) => (
    <div data-testid="widget">
      {symbol} {interval}
    </div>
  ),
}));
beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    },
  });

  localStorage.clear();
  useWorkspace.setState(useWorkspace.getInitialState());
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());
function mount() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}
    >
      <MemoryRouter>
        <WorkspacePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
it('keeps chart usable when all backend reads fail', async () => {
  const fetch = vi.fn().mockRejectedValue(new Error('Backend offline'));
  vi.stubGlobal('fetch', fetch);
  mount();
  expect(screen.getByTestId('widget')).toHaveTextContent('NASDAQ:AAPL D');
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Backend offline'));
  expect(fetch.mock.calls.every(([url]) => !String(url).includes('/candles'))).toBe(true);
});
it('passes selected existing watchlist instrument to the widget with the correct exchange and interval', async () => {
  const item = {
    id: 1,
    instrument_id: '2',
    symbol: '1155.KL',
    name: 'Maybank',
    provider_id: 'yfinance',
    timeframe: '1H',
    price_basis: 'split_adjusted',
    last_close: '10.36',
    last_time: null,
  };
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(async (url: string) => ({
      ok: true,
      json: async () => (url.endsWith('/watchlist') ? [item] : []),
    })),
  );
  mount();
  fireEvent.click((await screen.findByText('1155.KL')).closest('button')!);
  expect(screen.getByTestId('widget')).toHaveTextContent('MYX:MAYBANK 60');
});

it('mounts detail widgets without tabs only while information is open without remounting the chart', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [] }));
  mount();
  const chart = screen.getByTestId('widget');
  expect(document.querySelectorAll('script')).toHaveLength(0);
  expect(screen.getByRole('heading', { name: 'Watchlist' })).toBeInTheDocument();
  expect(screen.queryByRole('tablist', { name: 'Symbol information' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Research symbol information' }));
  await waitFor(() => expect(document.querySelectorAll('script')).toHaveLength(4));
  expect(screen.queryByRole('heading', { name: 'Watchlist' })).not.toBeInTheDocument();
  expect(screen.queryByText('Stored research prices')).not.toBeInTheDocument();
  expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
  expect(screen.getByTestId('widget')).toBe(chart);
  fireEvent.click(screen.getByRole('button', { name: 'Research symbol information' }));
  expect(document.querySelectorAll('script')).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Research watchlist' }));
  expect(screen.getByRole('heading', { name: 'Watchlist' })).toBeInTheDocument();
  expect(screen.queryByRole('tablist', { name: 'Symbol information' })).not.toBeInTheDocument();
  expect(document.querySelectorAll('script')).toHaveLength(0);
  expect(screen.getByTestId('widget')).toBe(chart);
});

it('opens + for any app selection and saves the chosen exact research series', async () => {
  useWorkspace.setState({ chartSelection: { symbol: 'OANDA:XAUUSD', interval: '60' } });
  const series = {
    instrument_id: 'asset-1',
    symbol: 'MSFT',
    name: 'Microsoft',
    exchange: 'XNAS',
    currency: 'USD',
    provider_id: 'yfinance',
    timeframe: '1D',
    price_basis: 'split_adjusted',
    first_time: '2026-01-01T00:00:00Z',
    last_time: '2026-12-03T00:00:00Z',
    updated_at: '2026-12-04T00:00:00Z',
    candle_count: 200,
  };
  const fetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => ({
    ok: true,
    json: async () => (url.endsWith('/series') ? [series] : init?.method === 'POST' ? {} : []),
  }));
  vi.stubGlobal('fetch', fetch);
  mount();
  fireEvent.click(screen.getByRole('button', { name: 'Add to watchlist' }));
  const add = await screen.findByRole('button', { name: /MSFT/ });
  fireEvent.click(add);
  await waitFor(() =>
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true),
  );
  const [, init] = fetch.mock.calls.find(([, init]) => init?.method === 'POST')!;
  expect(JSON.parse(String(init?.body))).toEqual({
    instrument_id: 'asset-1',
    provider_id: 'yfinance',
    timeframe: '1D',
    price_basis: 'split_adjusted',
  });
  expect(screen.getByTestId('widget')).toHaveTextContent('OANDA:XAUUSD 60');
});

it('preserves native regions 1/2/3 and provides exactly one custom 4/5 sidebar', () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [] }));
  mount();
  expect(screen.queryByRole('banner', { name: 'Chart toolbar' })).not.toBeInTheDocument();
  expect(screen.queryByRole('complementary', { name: 'Workspace panels' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Indicators' })).not.toBeInTheDocument();
  const chart = screen.getByTestId('widget');
  fireEvent.click(screen.getByRole('button', { name: 'Research Data Window' }));
  expect(screen.getByRole('heading', { name: 'Data Window' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Watchlist' })).not.toBeInTheDocument();
  expect(screen.getByTestId('widget')).toBe(chart);
  fireEvent.click(screen.getByRole('button', { name: 'Research watchlist' }));
  expect(screen.getByTestId('widget')).toBeInTheDocument();
  expect(screen.getAllByRole('complementary', { name: '5 Icon Sidebar' })).toHaveLength(1);
  expect(screen.getByRole('region', { name: '4 Main Sidebar' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Watchlist options' })).toBeInTheDocument();
});

it('collapses/switches the custom main panel and resizes without recreating the chart', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [] }));
  mount();
  const chart = screen.getByTestId('widget');
  const separator = screen.getByRole('separator', { name: 'Resize Main Sidebar' });
  const before = Number(separator.getAttribute('aria-valuenow'));
  fireEvent.keyDown(separator, { key: 'ArrowLeft' });
  expect(Number(separator.getAttribute('aria-valuenow'))).toBe(Math.min(480, before + 10));
  fireEvent.click(screen.getByRole('button', { name: 'Research watchlist' }));
  expect(screen.queryByRole('region', { name: '4 Main Sidebar' })).not.toBeInTheDocument();
  expect(screen.getByRole('complementary', { name: '5 Icon Sidebar' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Research symbol information' }));
  expect(screen.getByRole('region', { name: '4 Main Sidebar' })).toHaveTextContent(
    'Symbol information',
  );
  expect(screen.getByTestId('widget')).toBe(chart);
  await waitFor(() => expect(document.querySelectorAll('script')).toHaveLength(4));
});
