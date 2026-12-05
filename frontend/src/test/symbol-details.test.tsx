import { render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { SymbolDetails } from '../components/chart/SymbolDetails';
import { detailWidgetKinds, tradingViewWidget } from '../components/chart/tradingView';

it('shows supported official information widgets without tabs and excludes company widgets for Forex', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch');
  const view = render(<SymbolDetails symbol="NASDAQ:AAPL" interval="240" />);
  await waitFor(() => expect(document.querySelectorAll('script')).toHaveLength(4));
  expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Company Profile' })).toBeInTheDocument();
  const technical = Array.from(document.querySelectorAll('script')).find((script) =>
    script.src.includes('embed-widget-technical-analysis.js'),
  )!;
  expect(JSON.parse(technical.textContent!)).toMatchObject({
    symbol: 'NASDAQ:AAPL',
    interval: '4h',
    colorTheme: 'light',
  });
  view.rerender(<SymbolDetails symbol="OANDA:EURUSD" interval="D" />);
  await waitFor(() => expect(document.querySelectorAll('script')).toHaveLength(2));
  for (const script of document.querySelectorAll('script')) {
    expect(JSON.parse(script.textContent!).symbol).toBe('OANDA:EURUSD');
  }
  expect(screen.queryByRole('region', { name: 'Company Profile' })).not.toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
  view.unmount();
  expect(document.querySelectorAll('script')).toHaveLength(0);
  fetch.mockRestore();
});

it('uses the same explicit symbol for all detail widgets and excludes company widgets for Gold', () => {
  expect(detailWidgetKinds('OANDA:XAUUSD')).toEqual(['symbol-info', 'technical-analysis']);
  expect(detailWidgetKinds('MYX:MAYBANK')).toContain('financials');
  for (const kind of detailWidgetKinds('NASDAQ:AAPL')) {
    const definition = tradingViewWidget(kind, 'NASDAQ:AAPL', 'D');
    expect(definition.script).toMatch(
      /^https:\/\/s3\.tradingview\.com\/external-embedding\/embed-widget-/,
    );
    expect(definition.options).toMatchObject({
      symbol: 'NASDAQ:AAPL',
      colorTheme: 'light',
      width: '100%',
    });
  }
  expect(tradingViewWidget('symbol-info', 'NASDAQ:AAPL', 'D').options).not.toHaveProperty('height');
});
