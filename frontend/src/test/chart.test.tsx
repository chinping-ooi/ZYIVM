import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { TradingViewChart } from '../components/chart/TradingViewChart';
import { tradingViewSymbol, widgetInterval } from '../components/chart/tradingView';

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
    details: false,
    hide_top_toolbar: false,
    save_image: true,
  });
  expect(fetch).not.toHaveBeenCalled();
  view.rerender(<TradingViewChart key="MAYBANK" symbol="MYX:MAYBANK" interval="60" />);
  await waitFor(() => expect(document.querySelectorAll('script')).toHaveLength(1));
  expect(JSON.parse(document.querySelector('script')!.textContent!).symbol).toBe('MYX:MAYBANK');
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
