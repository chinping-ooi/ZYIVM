import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import { AnalysisPage } from '../pages/AnalysisPage';
import { ResearchDataWindow } from '../components/chart/ResearchDataWindow';
import {
  fetchCandles,
  fetchIndicators,
  fetchStoredSeries,
  type StoredSeries,
} from '../services/market';

vi.mock('../services/market', async (original) => ({
  ...(await original<typeof import('../services/market')>()),
  fetchStoredSeries: vi.fn(),
  fetchCandles: vi.fn(),
  fetchIndicators: vi.fn(),
}));

vi.mock('../components/chart/EmaResearchChart', () => ({
  EmaResearchChart: () => <div role="region" aria-label="EMA research chart" />,
}));
const series: StoredSeries = {
  instrument_id: '1',
  symbol: 'AAPL',
  name: 'Apple',
  exchange: 'XNAS',
  currency: 'USD',
  provider_id: 'yfinance',
  timeframe: '1D',
  price_basis: 'split_adjusted',
  first_time: '2026-01-01T14:30:00Z',
  last_time: '2026-01-02T14:30:00Z',
  updated_at: '2026-01-03T00:00:00Z',
  candle_count: 2,
};
function mount(symbol = 'NASDAQ:AAPL') {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}
    >
      <ResearchDataWindow symbol={symbol} interval="D" />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchStoredSeries).mockResolvedValue([series]);
  vi.mocked(fetchCandles).mockResolvedValue([
    {
      ...series,
      open_time: series.first_time,
      open: 10,
      high: 14,
      low: 9,
      close: 12,
      volume: null,
      is_closed: true,
    },
    {
      ...series,
      open_time: series.last_time,
      open: 12,
      high: 16,
      low: 11,
      close: 15,
      volume: 1234,
      is_closed: true,
    },
    {
      ...series,
      open_time: '2026-01-03T14:30:00Z',
      open: 15,
      high: 18,
      low: 14,
      close: 17,
      volume: 3,
      is_closed: false,
    },
  ]);
  vi.mocked(fetchIndicators).mockResolvedValue({
    points: [
      { open_time: series.first_time, ema_20: null, bb_basis: null },
      {
        open_time: series.last_time,
        ema_20: 13,
        ema_50: null,
        bb_basis: 12.5,
        bb_upper: 16,
        bb_lower: 9,
        confirmed_swings: [
          { side: 'high', label: 'HH', pivot_open_time: series.first_time, price: '14.25' },
        ],
        ema_intelligence: {
          alignment: 'bullish',
          crossed_above: [10, 20],
          crossed_below: [],
          slopes: { '20': 1.25 },
          slopes_percent: { '20': 0.75 },
          slope_lookback: 5,
          distance_first: 5,
          distance_second: 20,
          distance_price: 1,
          distance_percent: 6.67,
          spread_percent: 3,
          close_to_ema20_percent: 2,
        },
      },
    ],
    flipStatistics: {
      outcome_bars: 10,
      target_percent: 2,
      evaluated: 0,
      pending: 0,
      unavailable: 0,
      successful: 0,
      success_rate_percent: null,
    },
  });
});
it('aligns closed candle OHLCV and Python outputs by UTC timestamp and switches historical bars', async () => {
  mount();
  const ohlcv = await screen.findByRole('region', { name: 'OHLCV' });
  expect(ohlcv).toHaveTextContent('1,234');
  expect(ohlcv).toHaveTextContent('3 (25%)');
  expect(screen.getByText('22:30')).toBeInTheDocument();
  expect(await screen.findByRole('region', { name: 'EMA values' })).toHaveTextContent('13');
  const intelligence = screen.getByRole('region', { name: 'EMA Intelligence' });
  expect(intelligence).toHaveTextContent('Bullish');
  expect(intelligence).toHaveTextContent('10, 20');
  expect(intelligence).toHaveTextContent('EMA 20 slope · 5 bars (%)0.75');
  const structure = screen.getByRole('region', { name: 'Market Structure' });
  expect(structure).toHaveTextContent('HH');
  expect(structure).toHaveTextContent('14.25');
  fireEvent.change(screen.getByRole('combobox', { name: 'Research candle' }), {
    target: { value: series.first_time },
  });
  expect(within(ohlcv).getByText('Volume').nextElementSibling).toHaveTextContent('—');
  expect(screen.getByRole('region', { name: 'EMA values' })).not.toHaveTextContent('13');
  expect(screen.queryByRole('region', { name: 'EMA Intelligence' })).not.toBeInTheDocument();
  expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  expect(screen.queryByText('Object Tree')).not.toBeInTheDocument();
});
it('requires explicit source/basis selection when multiple exact series match', async () => {
  vi.mocked(fetchStoredSeries).mockResolvedValue([series, { ...series, price_basis: 'raw' }]);
  mount();
  await screen.findByRole('combobox', { name: 'Research source' });
  expect(fetchCandles).not.toHaveBeenCalled();
  expect(fetchIndicators).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole('combobox', { name: 'Research source' }), {
    target: { value: '1|yfinance|1D|raw' },
  });
  await waitFor(() =>
    expect(fetchCandles).toHaveBeenCalledWith(expect.objectContaining({ price_basis: 'raw' })),
  );
});
it('shows no matching research series without substituting another symbol or timeframe', async () => {
  mount('OANDA:XAUUSD');
  expect(await screen.findByText(/No stored research series/)).toBeInTheDocument();
  expect(fetchCandles).not.toHaveBeenCalled();
});
it('reports indicator failure while retaining actual OHLCV', async () => {
  vi.mocked(fetchIndicators).mockRejectedValue(new Error('Indicator history exceeds limit'));
  mount();
  expect(await screen.findByRole('alert')).toHaveTextContent('Indicator history exceeds limit');
  expect(await screen.findByRole('region', { name: 'OHLCV' })).toHaveTextContent('1,234');
});

it('opens the EMA chart directly on Analysis and reads the selected stored series', async () => {
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true;
      },
    },
    close: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false;
      },
    },
  });
  const second = {
    ...series,
    instrument_id: '2',
    symbol: '1155.KL',
    exchange: 'XKLS',
    name: 'Malayan Banking Berhad',
    price_basis: 'raw',
  };
  const weekly = { ...series, timeframe: '1W' };
  vi.mocked(fetchStoredSeries).mockResolvedValue([series, weekly, second]);
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}
    >
      <MemoryRouter>
        <AnalysisPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const picker = await screen.findByRole('button', { name: 'Search research series' });
  expect(await screen.findByRole('region', { name: 'EMA research chart' })).toBeInTheDocument();
  expect(picker).toHaveTextContent('AAPL');
  expect(screen.getByRole('button', { name: '1m' })).toBeDisabled();
  const options = screen.getByRole('region', { name: 'Indicators' });
  const candleSection = screen.getByRole('region', { name: 'Research candle' });
  const indicatorHeading = within(options).getByRole('heading', { name: 'Indicators' });
  const indicatorDisclosure = indicatorHeading.closest('details');
  fireEvent.click(indicatorHeading);
  expect(indicatorDisclosure).not.toHaveAttribute('open');
  expect(within(candleSection).getByRole('combobox', { name: 'Research candle' })).toBeVisible();
  fireEvent.click(indicatorHeading);
  expect(indicatorDisclosure).toHaveAttribute('open');
  const master = within(options).getByLabelText('Show EMA lines');
  const ema20 = within(options).getByLabelText('EMA 20', { exact: true });
  expect(ema20.closest('details')).not.toHaveAttribute('open');
  fireEvent.click(within(options).getByText('EMA', { exact: true }));
  expect(ema20).toBeChecked();
  expect(within(options).getByLabelText('Chart patterns')).toBeChecked();
  fireEvent.click(master);
  expect(screen.queryByRole('region', { name: 'EMA values' })).not.toBeInTheDocument();
  expect(ema20).toBeChecked();
  fireEvent.click(master);
  expect(screen.getByRole('region', { name: 'EMA values' })).toHaveTextContent('EMA 20');
  fireEvent.click(ema20);
  expect(screen.getByRole('region', { name: 'EMA values' })).not.toHaveTextContent(/EMA 20\b/);
  expect(fetchIndicators).not.toHaveBeenCalledWith(weekly);
  fireEvent.click(screen.getByRole('button', { name: '1W' }));
  expect(screen.getByRole('button', { name: '1W' })).toHaveAttribute('aria-pressed', 'true');
  await waitFor(() => expect(fetchIndicators).toHaveBeenCalledWith(weekly));
  expect(await screen.findByLabelText('EMA 20', { exact: true })).not.toBeChecked();
  fireEvent.click(picker);
  const dialog = screen.getByRole('dialog', { name: 'Research symbol search' });
  fireEvent.change(
    within(dialog).getByRole('textbox', { name: 'Search stored symbols or series' }),
    {
      target: { value: 'Maybank' },
    },
  );
  fireEvent.click(within(dialog).getByRole('button', { name: /1155\.KL/ }));
  expect(screen.queryByRole('dialog', { name: 'Research symbol search' })).not.toBeInTheDocument();
  await waitFor(() => expect(fetchCandles).toHaveBeenLastCalledWith(second));
  expect(
    await screen.findByRole('heading', { name: '1155.KL · 1D · yfinance' }),
  ).toBeInTheDocument();
});
