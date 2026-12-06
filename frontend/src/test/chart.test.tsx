import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { TradingViewChart } from '../components/chart/TradingViewChart';
import {
  advancedChartOptions,
  tradingViewSymbol,
  widgetInterval,
} from '../components/chart/tradingView';

it('uses the official light/autosize embed without requesting backend candles and cleans up on symbol change', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch');
  const view = render(
    <StrictMode>
      <TradingViewChart key="AAPL" symbol="NASDAQ:AAPL" interval="D" />
    </StrictMode>,
  );
  await waitFor(() => expect(document.querySelectorAll('script')).toHaveLength(1));
  const scripts = document.querySelectorAll('script');
  expect(scripts).toHaveLength(1);
  expect(scripts[0].src).toBe(
    'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js',
  );
  expect(JSON.parse(scripts[0].textContent!)).toMatchObject({
    symbol: 'NASDAQ:AAPL',
    theme: 'light',
    autosize: true,
    style: '1',
    allow_symbol_change: true,
    hide_side_toolbar: false,
    watchlist: [],
    details: true,
    hotlist: true,
    calendar: false,
    hide_top_toolbar: false,
    compareSymbols: [],
    studies: ['BB@tv-basicstudies'],
    hide_volume: false,
    save_image: true,
  });
  expect(fetch).not.toHaveBeenCalled();
  view.rerender(<TradingViewChart key="MAYBANK" symbol="MYX:MAYBANK" interval="60" />);
  await waitFor(() => expect(document.querySelectorAll('script')).toHaveLength(1));
  expect(JSON.parse(document.querySelector('script')!.textContent!)).toMatchObject({
    symbol: 'MYX:MAYBANK',
    compareSymbols: [],
    studies: ['BB@tv-basicstudies'],
    hide_volume: false,
  });
  view.unmount();
  expect(document.querySelectorAll('script')).toHaveLength(0);
  fetch.mockRestore();
});

it('reports script failure and retries without leaving duplicate embeds', async () => {
  render(<TradingViewChart symbol="NASDAQ:AAPL" interval="D" />);
  await waitFor(() => expect(document.querySelectorAll('script')).toHaveLength(1));
  fireEvent.error(document.querySelector('script')!);
  expect(screen.getByRole('alert')).toHaveTextContent('TradingView has not finished loading');
  fireEvent.click(screen.getByRole('button', { name: 'Retry chart' }));
  await waitFor(() => expect(document.querySelectorAll('script')).toHaveLength(1));
  const iframe = document.createElement('iframe');
  document.querySelector('.tradingview-widget-container')!.append(iframe);
  await waitFor(() => expect(iframe.title).toBe('TradingView Advanced Chart · NASDAQ:AAPL'));
  fireEvent.load(iframe);
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

it('maps provider tickers and intervals explicitly without guessing an unknown Bursa symbol', () => {
  expect(tradingViewSymbol('AAPL', 'XNAS')).toBe('NASDAQ:AAPL');
  expect(tradingViewSymbol('BRK-B', 'XNYS')).toBe('NYSE:BRK.B');
  expect(tradingViewSymbol('1155.KL', 'XKLS')).toBe('MYX:MAYBANK');
  expect(tradingViewSymbol('9999.KL', 'XKLS')).toBeNull();
  expect(tradingViewSymbol('AAPL')).toBeNull();
  expect(widgetInterval('4H')).toBe('240');
  expect(widgetInterval('1M')).toBe('M');
});

it('rebuilds the embed with a changed watchlist and keeps one script', async () => {
  const view = render(
    <TradingViewChart symbol="NASDAQ:AAPL" interval="D" watchlist={['NASDAQ:AAPL']} />,
  );
  await waitFor(() => expect(document.querySelectorAll('script')).toHaveLength(1));
  const original = document.querySelector('script');
  view.rerender(
    <TradingViewChart
      symbol="NASDAQ:AAPL"
      interval="D"
      watchlist={['NASDAQ:AAPL', 'NASDAQ:MSFT']}
    />,
  );
  await waitFor(() => expect(document.querySelectorAll('script')).toHaveLength(1));
  const updated = document.querySelector('script');
  expect(updated).not.toBe(original);
  expect(JSON.parse(updated!.textContent!).watchlist).toEqual(['NASDAQ:AAPL', 'NASDAQ:MSFT']);
});

it('passes the saved timeframe and indicators through supported embed options', () => {
  const preferences = {
    timeframe: '1M',
    bollingerBands: false,
    macd: true,
    volume: false,
  } as const;
  expect(
    advancedChartOptions('NASDAQ:AAPL', widgetInterval(preferences.timeframe), [], preferences),
  ).toMatchObject({ interval: 'M', studies: ['MACD@tv-basicstudies'], hide_volume: true });
});
