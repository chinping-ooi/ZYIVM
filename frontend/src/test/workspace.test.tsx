import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AppLayout } from '../components/layout/AppLayout';
import { WorkspacePage } from '../pages/WorkspacePage';
import { useWorkspace } from '../stores/workspace';

vi.mock('../components/chart/TradingViewChart', () => ({
  TradingViewChart: ({
    symbol,
    interval,
    watchlist,
  }: {
    symbol: string;
    interval: string;
    watchlist?: readonly string[];
  }) => (
    <div data-testid="widget" data-watchlist={watchlist?.join(',')}>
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
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<WorkspacePage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
it('keeps chart usable when all backend reads fail', async () => {
  const fetch = vi.fn().mockRejectedValue(new Error('Backend offline'));
  vi.stubGlobal('fetch', fetch);
  mount();
  expect(screen.getByTestId('widget')).toHaveTextContent('NASDAQ:AAPL D');
  fireEvent.click(screen.getByRole('button', { name: 'Research watchlist' }));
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
  fireEvent.click(screen.getByRole('button', { name: 'Research watchlist' }));
  fireEvent.click((await screen.findByText('1155.KL')).closest('button')!);
  expect(screen.getByTestId('widget')).toHaveTextContent('MYX:MAYBANK 60');
  expect(screen.queryByRole('region', { name: '4 Main Sidebar' })).not.toBeInTheDocument();
});

it('mounts detail widgets without tabs only while information is open without remounting the chart', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [] }));
  mount();
  const chart = screen.getByTestId('widget');
  expect(document.querySelectorAll('script')).toHaveLength(0);
  expect(screen.queryByRole('region', { name: '4 Main Sidebar' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Research watchlist' }));
  expect(screen.getByRole('heading', { name: 'Watchlist' })).toBeInTheDocument();
  expect(screen.queryByRole('tablist', { name: 'Symbol information' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Research symbol information' }));
  expect(screen.getByRole('region', { name: '4 Main Sidebar' })).toHaveClass('sidebar-drawer');
  expect(screen.queryByRole('separator')).not.toBeInTheDocument();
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
  let saved = false;
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') saved = true;
    if (init?.method === 'DELETE') saved = false;
    const payload = url.endsWith('/series')
      ? [series]
      : url.endsWith('/watchlist') && init?.method === 'GET'
        ? saved
          ? [{ ...series, id: 1, last_close: '100' }]
          : []
        : {};
    return { ok: true, json: async () => payload };
  });
  vi.stubGlobal('fetch', fetch);
  mount();
  fireEvent.click(screen.getByRole('button', { name: 'Research watchlist' }));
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
  await waitFor(() =>
    expect(screen.getByTestId('widget').getAttribute('data-watchlist')).toContain('NASDAQ:MSFT'),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Research watchlist' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Remove MSFT from watchlist' }));
  await waitFor(() =>
    expect(screen.getByTestId('widget').getAttribute('data-watchlist')).not.toContain(
      'NASDAQ:MSFT',
    ),
  );
});

it('preserves native regions 1/2/3 and provides exactly one custom 4/5 sidebar', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () =>
        url.endsWith('/watchlist/symbols') ? ['NASDAQ:NVDA', 'CAPITALCOM:DXY'] : [],
    })),
  );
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
  expect(await screen.findByText('NVDA')).toBeInTheDocument();
  expect(screen.getByText('DXY')).toBeInTheDocument();
  expect(chart).toHaveAttribute('data-watchlist', 'NASDAQ:NVDA,CAPITALCOM:DXY');
});

it('opens and closes the Watchlist drawer without recreating the chart', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [] }));
  mount();
  const chart = screen.getByTestId('widget');
  fireEvent.click(screen.getByRole('button', { name: 'Research watchlist' }));
  expect(screen.getByRole('region', { name: '4 Main Sidebar' })).toHaveClass('sidebar-drawer');
  expect(screen.queryByRole('separator')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss drawer' }));
  expect(screen.queryByRole('region', { name: '4 Main Sidebar' })).not.toBeInTheDocument();
  expect(screen.getByRole('complementary', { name: '5 Icon Sidebar' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Research symbol information' }));
  expect(screen.getByRole('region', { name: '4 Main Sidebar' })).toHaveTextContent(
    'Symbol information',
  );
  expect(screen.getByTestId('widget')).toBe(chart);
  await waitFor(() => expect(document.querySelectorAll('script')).toHaveLength(4));
});

it('loads the selected market widget on demand and preserves the chart when switching', () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [] }));
  mount();
  const chart = screen.getByTestId('widget');
  expect(document.querySelectorAll('script[type="module"]')).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'News Feed' }));
  expect(screen.getByRole('heading', { name: 'News Feed' })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: '4 Main Sidebar' })).toHaveClass('sidebar-drawer');
  expect(document.querySelector('script[type="module"]')).toHaveAttribute(
    'src',
    'https://widgets.tradingview-widget.com/w/en/tv-news-feed.js',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Economic Calendar' }));
  expect(screen.queryByRole('heading', { name: 'News Feed' })).not.toBeInTheDocument();
  expect(screen.getByRole('region', { name: '4 Main Sidebar' })).toHaveClass('sidebar-drawer');
  expect(document.querySelectorAll('script[type="module"]')).toHaveLength(0);
  const script = document.querySelector('script[src$="/embed-widget-events.js"]')!;
  expect(script).toBeInTheDocument();
  fireEvent.error(script);
  expect(screen.getByRole('alert')).toHaveTextContent(
    'TradingView Economic Calendar is unavailable',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Close drawer' }));
  expect(screen.queryByRole('region', { name: '4 Main Sidebar' })).not.toBeInTheDocument();
  expect(screen.getByTestId('widget')).toBe(chart);
});

it('uses the exact selected watchlist series in the Data Window drawer', async () => {
  const series = {
    instrument_id: 'asset-1',
    symbol: 'AAPL',
    name: 'Apple',
    exchange: 'XNAS',
    currency: 'USD',
    provider_id: 'yfinance',
    timeframe: '1D',
    price_basis: 'split_adjusted',
    first_time: '2026-12-01T00:00:00Z',
    last_time: '2026-12-03T00:00:00Z',
    updated_at: '2026-12-04T00:00:00Z',
    candle_count: 2,
  };
  const raw = { ...series, price_basis: 'raw' };
  const fetch = vi.fn(async (url: string) => {
    const selected = url.includes('price_basis=raw') ? raw : series;
    let payload: unknown = [];
    if (url.endsWith('/series')) payload = [series, raw];
    if (url.endsWith('/watchlist')) {
      payload = [
        { ...series, id: 1, last_close: '100' },
        { ...raw, id: 2, last_close: '200' },
      ];
    }
    if (url.includes('/candles?')) {
      const price = selected === raw ? 200 : 100;
      payload = [
        {
          ...selected,
          open_time: selected.last_time,
          open: price,
          high: price,
          low: price,
          close: price,
          volume: null,
          is_closed: true,
        },
      ];
    }
    if (url.includes('/indicators?')) payload = { ...selected, points: [] };
    return { ok: true, json: async () => payload };
  });
  vi.stubGlobal('fetch', fetch);
  mount();
  const watchlist = screen.getByRole('button', { name: 'Research watchlist' });
  const dataWindow = screen.getByRole('button', { name: 'Research Data Window' });

  for (const [price, basis] of [
    ['100', 'split_adjusted'],
    ['200', 'raw'],
  ]) {
    fireEvent.click(watchlist);
    fireEvent.click((await screen.findByText(`${price}.00`)).closest('button')!);
    fireEvent.click(dataWindow);
    expect(screen.getByRole('region', { name: '4 Main Sidebar' })).toHaveClass('sidebar-drawer');
    expect(await screen.findByRole('region', { name: 'OHLCV' })).toHaveTextContent(price);
    expect(screen.queryByRole('combobox', { name: 'Research source' })).not.toBeInTheDocument();
    expect(
      fetch.mock.calls.some(
        ([url]) => url.includes('/indicators?') && url.includes(`price_basis=${basis}`),
      ),
    ).toBe(true);
  }
});
