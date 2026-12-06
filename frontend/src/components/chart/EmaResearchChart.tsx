import { useEffect, useRef } from 'react';
import {
  CandlestickSeries,
  LineSeries,
  createChart,
  createSeriesMarkers,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { IndicatorPoint, MarketCandle } from '../../services/market';

const EMA_LINES = [
  { period: 5, color: '#2259cf' },
  { period: 10, color: '#bd6021' },
  { period: 20, color: '#13806e' },
  { period: 50, color: '#8d49a6' },
  { period: 100, color: '#7f5539' },
  { period: 200, color: '#495367' },
] as const;

const chartTime = (value: string) => (Date.parse(value) / 1000) as UTCTimestamp;

export function EmaResearchChart({
  candles,
  indicators,
  priceDigits,
  onSelectCandle,
  emaPeriods,
  showCrosses = true,
  chartStyle = 'candles',
}: {
  candles: MarketCandle[];
  indicators: IndicatorPoint[];
  priceDigits: number;
  emaPeriods?: number[];
  showCrosses?: boolean;
  chartStyle?: 'candles' | 'line';
  onSelectCandle: (time: string) => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const applyVisibility = useRef<
    ((periods: number[] | undefined, crosses: boolean) => void) | null
  >(null);

  useEffect(() => {
    if (!element.current) return;
    const closed = candles.filter((bar) => bar.is_closed);
    const byTime = new Map(closed.map((bar) => [chartTime(bar.open_time), bar.open_time]));
    const points = indicators.filter((point) => byTime.has(chartTime(point.open_time)));
    const date = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kuala_Lumpur',
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    const chart = createChart(element.current, {
      autoSize: true,
      localization: { timeFormatter: (time: Time) => date.format(Number(time) * 1000) },
      timeScale: { timeVisible: true, secondsVisible: false },
    });
    const priceFormat = {
      type: 'price' as const,
      precision: priceDigits,
      minMove: 10 ** -priceDigits,
    };
    const price =
      chartStyle === 'line'
        ? chart.addSeries(LineSeries, { color: '#2259cf', lineWidth: 2, priceFormat })
        : chart.addSeries(CandlestickSeries, { priceFormat });
    price.setData(
      closed.map((bar) => ({
        time: chartTime(bar.open_time),
        value: bar.close,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
      })),
    );

    const overlays = EMA_LINES.map(({ period, color }) => {
      const line = chart.addSeries(LineSeries, {
        color,
        lineWidth: period === 5 ? 2 : 1,
        lastValueVisible: false,
        priceLineVisible: false,
        priceFormat,
      });
      line.setData(
        points.map((point) => {
          const time = chartTime(point.open_time);
          const value = point[`ema_${period}`];
          return typeof value === 'number' ? { time, value } : { time };
        }),
      );
      return { period, line };
    });

    const markers: SeriesMarker<UTCTimestamp>[] = [];
    for (const point of points) {
      const intelligence = point.ema_intelligence;
      if (!intelligence) continue;
      const time = chartTime(point.open_time);
      if (intelligence.crossed_above.length) {
        markers.push({ time, position: 'belowBar', shape: 'arrowUp', color: '#087c66' });
      }
      if (intelligence.crossed_below.length) {
        markers.push({ time, position: 'aboveBar', shape: 'arrowDown', color: '#b63535' });
      }
    }
    const markerLayer = createSeriesMarkers(price);
    applyVisibility.current = (periods, crosses) => {
      for (const { period, line } of overlays) {
        line.applyOptions({ visible: !periods || periods.includes(period) });
      }
      markerLayer.setMarkers(crosses ? markers : []);
    };

    chart.subscribeClick(({ time }) => {
      if (typeof time !== 'number') return;
      const candle = byTime.get(time);
      if (candle) onSelectCandle(candle);
    });
    const lastBar = closed.length - 1;
    if (lastBar > 79)
      chart.timeScale().setVisibleLogicalRange({ from: lastBar - 79, to: lastBar + 2 });
    else chart.timeScale().fitContent();

    return () => {
      applyVisibility.current = null;
      chart.remove();
    };
  }, [candles, chartStyle, indicators, onSelectCandle, priceDigits]);

  useEffect(() => {
    applyVisibility.current?.(emaPeriods, showCrosses);
  }, [candles, chartStyle, emaPeriods, indicators, onSelectCandle, priceDigits, showCrosses]);

  return (
    <section className="ema-research-chart" aria-label="EMA research chart">
      <div className="ema-chart-legend" aria-label="EMA line colors">
        {EMA_LINES.filter(({ period }) => !emaPeriods || emaPeriods.includes(period)).map(
          ({ period, color }) => (
            <span key={period} style={{ color }}>
              EMA {period}
            </span>
          ),
        )}
      </div>
      <div className="ema-chart-canvas" ref={element} />
      <p className="research-data-note">
        {showCrosses && '↑ EMA 5 crossed above · ↓ EMA 5 crossed below. '}Select a candle to see its
        values.
      </p>
      <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">
        Charts by TradingView
      </a>
    </section>
  );
}
