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

export type ResearchOverlays = Record<
  | 'structure'
  | 'swings'
  | 'levels'
  | 'trendlines'
  | 'sweeps'
  | 'falseBreakouts'
  | 'patterns'
  | 'candlePatterns'
  | 'flips',
  boolean
>;

const CANDLE_PATTERNS = /^(doji|hammer|.*_pin_bar|.*_engulfing)$/;

export function EmaResearchChart({
  candles,
  indicators,
  priceDigits,
  onSelectCandle,
  emaPeriods,
  showCrosses = true,
  overlays,
  chartStyle = 'candles',
}: {
  candles: MarketCandle[];
  indicators: IndicatorPoint[];
  priceDigits: number;
  emaPeriods?: number[];
  showCrosses?: boolean;
  overlays?: ResearchOverlays;
  chartStyle?: 'candles' | 'line';
  onSelectCandle: (time: string) => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const applyVisibility = useRef<
    ((periods: number[] | undefined, crosses: boolean, settings?: ResearchOverlays) => void) | null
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

    const emaLines = EMA_LINES.map(({ period, color }) => {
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

    const structureLines = (['support_line', 'resistance_line'] as const).map((field) => {
      const line = chart.addSeries(LineSeries, {
        color: field.startsWith('support') ? '#13806e' : '#9b5641',
        lineWidth: 1,
        lineStyle: field.endsWith('_line') ? 2 : 0,
        priceLineVisible: false,
        lastValueVisible: false,
        visible: false,
        priceFormat,
      });
      line.setData(
        points.map((point) => {
          const time = chartTime(point.open_time);
          const value = point.structure?.[field];
          return typeof value === 'number' ? { time, value } : { time };
        }),
      );
      return line;
    });

    const markerLayer = createSeriesMarkers(price);
    const levelLines: ReturnType<typeof price.createPriceLine>[] = [];
    applyVisibility.current = (periods, crosses, settings) => {
      for (const { period, line } of emaLines) {
        line.applyOptions({ visible: !periods || periods.includes(period) });
      }
      for (const line of structureLines) line.applyOptions({ visible: !!settings?.trendlines });
      for (const line of levelLines.splice(0)) price.removePriceLine(line);
      if (settings?.levels) {
        for (const [field, title, color] of [
          ['support', 'Support', '#13806e'],
          ['resistance', 'Resistance', '#9b5641'],
        ] as const) {
          const value = points.at(-1)?.structure?.[field];
          if (typeof value === 'number') {
            levelLines.push(
              price.createPriceLine({ price: value, title, color, lineWidth: 1, lineStyle: 2 }),
            );
          }
        }
      }

      const markers: SeriesMarker<UTCTimestamp>[] = [];
      for (const point of points) {
        const time = chartTime(point.open_time);
        const flip =
          settings?.flips && point.ema_flip?.state === 'confirmed' ? point.ema_flip : null;
        const structural = point.structure?.events.find(
          (event) =>
            (settings?.structure && /^(bos|choch)_/.test(event)) ||
            (settings?.sweeps && event.startsWith('liquidity_sweep_')) ||
            (settings?.falseBreakouts && event.startsWith('false_breakout_')),
        );
        const pattern = point.patterns?.some((event) =>
          CANDLE_PATTERNS.test(event) ? settings?.candlePatterns : settings?.patterns,
        );
        const swing = settings?.swings ? point.confirmed_swings?.[0] : undefined;
        const intelligence = point.ema_intelligence;
        const up = !!intelligence?.crossed_above.length;
        const down = !!intelligence?.crossed_below.length;
        if (flip) {
          const bullish = flip.direction === 'up';
          markers.push({
            time,
            position: bullish ? 'belowBar' : 'aboveBar',
            shape: bullish ? 'arrowUp' : 'arrowDown',
            color: bullish ? '#087c66' : '#b63535',
            size: 0.65,
            text: bullish ? 'Flip ↑' : 'Flip ↓',
          });
        } else if (structural) {
          const text = structural.startsWith('choch_')
            ? 'CHoCH'
            : structural.startsWith('bos_')
              ? 'BOS'
              : structural.startsWith('false_')
                ? 'FB'
                : 'SW';
          markers.push({
            time,
            position: 'aboveBar',
            shape: 'square',
            size: 0.55,
            color: '#805a24',
            text,
          });
        } else if (pattern) {
          markers.push({
            time,
            position: 'belowBar',
            shape: 'circle',
            size: 0.45,
            color: '#285ea0',
          });
        } else if (swing) {
          markers.push({
            time,
            position: swing.side === 'high' ? 'aboveBar' : 'belowBar',
            shape: 'circle',
            size: 0.55,
            color: '#604691',
            text: swing.label,
          });
        } else if (crosses && (up || down)) {
          markers.push({
            time,
            position: up ? 'belowBar' : 'aboveBar',
            shape: up ? 'arrowUp' : 'arrowDown',
            color: up ? '#087c66' : '#b63535',
            size: 0.6,
          });
        }
      }
      markerLayer.setMarkers(markers);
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
    applyVisibility.current?.(emaPeriods, showCrosses, overlays);
  }, [
    candles,
    chartStyle,
    emaPeriods,
    indicators,
    onSelectCandle,
    priceDigits,
    showCrosses,
    overlays,
  ]);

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
        {showCrosses && '↑ EMA 5 crossed above · ↓ EMA 5 crossed below. '}
        {overlays?.swings && 'Swing labels mark confirmation bars. '}
        {(overlays?.patterns || overlays?.candlePatterns) && 'Blue dot: pattern. '}
        {overlays?.sweeps && 'SW: liquidity sweep. '}
        {overlays?.falseBreakouts && 'FB: false breakout. '}
        Select a candle for event details.
      </p>
      <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">
        Charts by TradingView
      </a>
    </section>
  );
}
