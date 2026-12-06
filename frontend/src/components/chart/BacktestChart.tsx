import { useEffect, useRef } from 'react';
import {
  CandlestickSeries,
  createChart,
  createSeriesMarkers,
  LineSeries,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { BacktestResult } from '../../services/backtesting';

const chartTime = (value: string) => (Date.parse(value) / 1000) as UTCTimestamp;
const localTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kuala_Lumpur',
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function BacktestChart({ result }: { result: BacktestResult }) {
  const surface = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!surface.current) return;
    const chart = createChart(surface.current, {
      autoSize: true,
      timeScale: { timeVisible: true },
      localization: { timeFormatter: (time: Time) => localTime.format(Number(time) * 1000) },
    });
    const prices = chart.addSeries(CandlestickSeries, { priceLineVisible: false });
    prices.setData(result.bars.map((bar) => ({ ...bar, time: chartTime(bar.time) })));
    const markers: SeriesMarker<UTCTimestamp>[] = result.trades.flatMap((trade) => [
      {
        time: chartTime(trade.entry_time),
        position: 'belowBar',
        shape: 'arrowUp',
        color: '#087c66',
      },
      {
        time: chartTime(trade.exit_time),
        position: 'aboveBar',
        shape: 'arrowDown',
        color: '#b63535',
      },
    ]);
    createSeriesMarkers(prices, markers);
    const equity = chart.addSeries(
      LineSeries,
      { color: '#285ea0', title: 'Equity', priceLineVisible: false },
      1,
    );
    equity.setData(
      result.curve.map((point) => ({ time: chartTime(point.time), value: point.equity })),
    );
    const drawdown = chart.addSeries(
      LineSeries,
      {
        color: '#b63535',
        title: 'Drawdown',
        priceLineVisible: false,
        priceFormat: { type: 'percent' },
      },
      2,
    );
    drawdown.setData(
      result.curve.map((point) => ({ time: chartTime(point.time), value: point.drawdown_percent })),
    );
    chart.panes()[0]?.setStretchFactor(3);
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [result]);

  return (
    <section aria-label="Backtest charts">
      <div className="backtest-chart" ref={surface} />
      <p className="card-note">
        Price and trade fills · Equity · Drawdown. Green arrow is entry, red is exit.{' '}
        <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">
          Charts by TradingView
        </a>
      </p>
    </section>
  );
}
