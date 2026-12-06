import { lazy, Suspense, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  fetchCandles,
  fetchIndicators,
  fetchStoredSeries,
  seriesKey,
  type StoredSeries,
} from '../../services/market';
import type { WatchItem } from '../../services/monitor';
import type { ResearchOverlays } from './EmaResearchChart';
import { tradingViewSymbol, widgetInterval } from './tradingView';

import { ResearchDataSection } from './ResearchDataSection';

const EmaResearchChart = lazy(() =>
  import('./EmaResearchChart').then((module) => ({ default: module.EmaResearchChart })),
);

const format = (value: unknown, digits = 2) =>
  typeof value === 'number' && Number.isFinite(value)
    ? value.toLocaleString('en-US', { maximumFractionDigits: digits })
    : '—';
const localTime = (time: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', ...options }).format(
    new Date(time),
  );

/** Research data only: native TradingView crosshair and indicator state are not accessible. */
export function ResearchDataWindow({
  symbol,
  interval,
  watchItem,
  storedSeries,
  emaPeriods,
  showCrosses,
  overlays,
  indicatorControls,
  comparisonTimeframe,
  chartStyle,
}:
  | {
      symbol: string;
      interval: string;
      watchItem?: WatchItem;
      storedSeries?: never;
      emaPeriods?: never;
      showCrosses?: never;
      overlays?: never;
      indicatorControls?: never;
      comparisonTimeframe?: never;
      chartStyle?: never;
    }
  | {
      storedSeries: StoredSeries;
      symbol?: never;
      interval?: never;
      watchItem?: never;
      emaPeriods?: number[];
      showCrosses?: boolean;
      overlays?: ResearchOverlays;
      indicatorControls?: ReactNode;
      comparisonTimeframe?: string;
      chartStyle?: 'candles' | 'line';
    }) {
  const [chosen, setChosen] = useState('');
  const [barTime, setBarTime] = useState('');
  const [showChart, setShowChart] = useState(false);
  const catalog = useQuery({
    queryKey: ['market', 'series'],
    queryFn: fetchStoredSeries,
    enabled: !storedSeries,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const watchKey = watchItem ? seriesKey(watchItem) : undefined;
  const candidates =
    catalog.data?.filter((series) =>
      watchKey
        ? seriesKey(series) === watchKey
        : tradingViewSymbol(series.symbol, series.exchange) === symbol &&
          widgetInterval(series.timeframe) === interval,
    ) ?? [];
  // Multiple sources/bases must be selected explicitly; never silently substitute one.
  const selected =
    storedSeries ??
    candidates.find((series) => seriesKey(series) === chosen) ??
    (candidates.length === 1 ? candidates[0] : undefined);
  const key = selected ? seriesKey(selected) : '';
  const candles = useQuery({
    queryKey: ['research-window', 'candles', key, selected?.last_time],
    queryFn: () => fetchCandles(selected!),
    enabled: !!selected,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const indicators = useQuery({
    queryKey: ['research-window', 'indicators', key, selected?.last_time, comparisonTimeframe],
    queryFn: () =>
      comparisonTimeframe
        ? fetchIndicators(selected!, comparisonTimeframe)
        : fetchIndicators(selected!),
    enabled: !!selected,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const closed = candles.data?.filter((bar) => bar.is_closed) ?? [];
  const bar = closed.find((row) => row.open_time === barTime) ?? closed.at(-1);
  const indicatorPoints = indicators.data?.points;
  const point = indicatorPoints?.find((row) => row.open_time === bar?.open_time);
  const intelligence = point?.ema_intelligence;
  const flipStatistics = indicators.data?.flipStatistics;
  const labels = (values: string[] | undefined) =>
    values?.length
      ? values
          .map((value) => {
            if (value.startsWith('liquidity_sweep_')) {
              return value.endsWith('_up') ? 'Sweep above resistance' : 'Sweep below support';
            }
            if (value.startsWith('false_breakout_')) {
              return value.endsWith('_up') ? 'Failed upside breakout' : 'Failed downside breakout';
            }
            const words = value.replace(/_(up|down)$/, (_, direction: string) =>
              direction === 'up' ? ' · Bullish' : ' · Bearish',
            );
            return words
              .split(/[_ ]/)
              .map(
                (word) =>
                  ({ bos: 'BOS', choch: 'CHoCH', rsi: 'RSI', macd: 'MACD' })[word] ??
                  word.charAt(0).toUpperCase() + word.slice(1),
              )
              .join(' ');
          })
          .join(' · ')
      : '—';
  const change = bar ? bar.close - bar.open : null;
  const percent = bar && bar.open !== 0 && change !== null ? (change / bar.open) * 100 : null;
  const displaySymbol = selected && tradingViewSymbol(selected.symbol, selected.exchange);
  const priceDigits = ['NASDAQ', 'NYSE', 'AMEX', 'MYX'].includes(
    (displaySymbol || (!watchItem ? symbol : '') || '').split(':')[0],
  )
    ? 2
    : 5;
  const tone = change === null || change === 0 ? '' : change > 0 ? 'positive' : 'negative';
  function row(label: string, value: unknown, color = '') {
    return (
      <div className="research-data-row" key={label}>
        <dt>{label}</dt>
        <dd className={color}>{format(value, priceDigits)}</dd>
      </div>
    );
  }
  return (
    <div className="research-data-window">
      {!storedSeries && (
        <>
          <p className="research-data-note">
            Zyrels stored data ·{' '}
            {watchItem
              ? `Watchlist selection ${watchItem.symbol} · ${watchItem.timeframe}`
              : `App selection ${symbol} · ${interval}`}
            . Independent of the TV chart and crosshair.
          </p>
          {catalog.isPending && <p role="status">Loading research series…</p>}
          {catalog.error && <p role="alert">{catalog.error.message}</p>}
          {catalog.data && candidates.length === 0 && (
            <p>
              {watchItem
                ? 'The selected watchlist series has no matching stored data.'
                : 'No stored research series for this app symbol and timeframe. Sync it in Settings first.'}
            </p>
          )}
          {candidates.length > 1 && (
            <ResearchDataSection title="Research source">
              <select
                aria-label="Research source"
                value={selected ? key : ''}
                onChange={(event) => {
                  setChosen(event.target.value);
                  setBarTime('');
                }}
              >
                <option value="">Select provider / price basis</option>
                {candidates.map((series) => (
                  <option key={seriesKey(series)} value={seriesKey(series)}>
                    {series.provider_id} · {series.price_basis.replaceAll('_', ' ')}
                  </option>
                ))}
              </select>
            </ResearchDataSection>
          )}
        </>
      )}
      {selected && (
        <>
          <p className="research-data-note">
            {selected.symbol} · {selected.timeframe} · {selected.provider_id} ·{' '}
            {selected.price_basis.replaceAll('_', ' ')} · {selected.currency}
          </p>
          {candles.isPending && <p role="status">Loading stored candles…</p>}
          {candles.error && <p role="alert">{candles.error.message}</p>}
          {candles.data && closed.length === 0 && <p>No closed candles available.</p>}
          {bar && (
            <>
              <div className={storedSeries ? 'analysis-chart-column' : undefined}>
                {candles.data && indicatorPoints && (
                  <>
                    {!storedSeries && (
                      <button
                        className="button button-ghost research-chart-toggle"
                        type="button"
                        aria-expanded={showChart}
                        onClick={() => setShowChart((open) => !open)}
                      >
                        {showChart ? 'Hide EMA chart' : 'Show EMA chart'}
                      </button>
                    )}
                    {(storedSeries || showChart) && (
                      <Suspense fallback={<p role="status">Loading EMA chart…</p>}>
                        <EmaResearchChart
                          key={key}
                          candles={candles.data}
                          indicators={indicatorPoints}
                          priceDigits={priceDigits}
                          onSelectCandle={setBarTime}
                          emaPeriods={emaPeriods}
                          showCrosses={showCrosses}
                          overlays={overlays}
                          chartStyle={chartStyle}
                        />
                      </Suspense>
                    )}
                  </>
                )}
              </div>
              <div
                className={storedSeries ? 'analysis-data-panel' : undefined}
                id={storedSeries ? 'analysis-data-window' : undefined}
                tabIndex={storedSeries ? -1 : undefined}
              >
                {storedSeries && <h2>Data Window</h2>}
                {indicatorControls}
                <ResearchDataSection title="Research candle">
                  <select
                    aria-label="Research candle"
                    value={barTime}
                    onChange={(event) => setBarTime(event.target.value)}
                  >
                    <option value="">Latest closed candle</option>
                    {[...closed].reverse().map((candle) => (
                      <option key={candle.open_time} value={candle.open_time}>
                        {localTime(candle.open_time, { dateStyle: 'medium', timeStyle: 'short' })}
                      </option>
                    ))}
                  </select>
                  <dl>
                    <div className="research-data-row">
                      <dt>Date</dt>
                      <dd>{localTime(bar.open_time, { dateStyle: 'medium' })}</dd>
                    </div>
                    <div className="research-data-row">
                      <dt>Time · UTC+8</dt>
                      <dd>{localTime(bar.open_time, { timeStyle: 'short' })}</dd>
                    </div>
                  </dl>
                </ResearchDataSection>
                <ResearchDataSection
                  label="OHLCV"
                  title={`${selected.symbol} · ${selected.timeframe} · ${selected.provider_id}`}
                >
                  <dl>
                    {row('Open', bar.open, tone)}
                    {row('High', bar.high, tone)}
                    {row('Low', bar.low, tone)}
                    {row('Close', bar.close, tone)}
                    <div className="research-data-row">
                      <dt>Bar change</dt>
                      <dd className={tone}>
                        {format(change, priceDigits)} ({format(percent)}%)
                      </dd>
                    </div>
                    {row('Volume', bar.volume)}
                  </dl>
                </ResearchDataSection>
                {indicators.isPending && <p role="status">Calculating Python indicators…</p>}
                {indicators.error && <p role="alert">{indicators.error.message}</p>}
                {indicators.data && (
                  <>
                    {(!emaPeriods || emaPeriods.length > 0) && (
                      <ResearchDataSection title="EMA values">
                        <dl>
                          {(emaPeriods ?? [20, 50, 100, 200]).map((period) =>
                            row(`EMA ${period}`, point?.[`ema_${period}`], 'research-ema'),
                          )}
                        </dl>
                      </ResearchDataSection>
                    )}
                    {intelligence && (
                      <ResearchDataSection title="EMA Intelligence">
                        <dl>
                          <div className="research-data-row">
                            <dt>Alignment</dt>
                            <dd>
                              {intelligence.alignment
                                ? intelligence.alignment[0].toUpperCase() +
                                  intelligence.alignment.slice(1)
                                : 'Warming up'}
                            </dd>
                          </div>
                          {row('EMA spread (%)', intelligence.spread_percent)}
                          {row('Close to EMA 20 (%)', intelligence.close_to_ema20_percent)}
                          {row('EMA 20 slope / bar', intelligence.slopes['20'])}
                          {row(
                            `EMA 20 slope · ${intelligence.slope_lookback} bars (%)`,
                            intelligence.slopes_percent['20'],
                          )}
                          {row(
                            `EMA ${intelligence.distance_first} to ${intelligence.distance_second} distance (% of close)`,
                            intelligence.distance_percent,
                          )}
                          {[
                            ['EMA 5 crossed above', intelligence.crossed_above],
                            ['EMA 5 crossed below', intelligence.crossed_below],
                          ].map(([label, periods]) => (
                            <div className="research-data-row" key={String(label)}>
                              <dt>{label}</dt>
                              <dd>
                                {Array.isArray(periods) && periods.length
                                  ? periods.join(', ')
                                  : '—'}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </ResearchDataSection>
                    )}
                    {point?.confirmed_swings && (
                      <ResearchDataSection title="Market Structure">
                        {point.confirmed_swings.length ? (
                          <dl>
                            {point.confirmed_swings.map((swing) => (
                              <div className="research-data-row" key={swing.side}>
                                <dt>
                                  {swing.label} ·{' '}
                                  {localTime(swing.pivot_open_time, {
                                    dateStyle: 'medium',
                                    timeStyle: 'short',
                                  })}
                                </dt>
                                <dd>{format(Number(swing.price), priceDigits)}</dd>
                              </div>
                            ))}
                          </dl>
                        ) : (
                          <p className="research-data-note">No swing confirmed on this candle.</p>
                        )}
                      </ResearchDataSection>
                    )}
                    {point?.structure && (
                      <ResearchDataSection title="Structure levels">
                        <dl>
                          {row('Support', point.structure.support)}
                          {row('Resistance', point.structure.resistance)}
                          {row('Support trendline', point.structure.support_line)}
                          {row('Resistance trendline', point.structure.resistance_line)}
                          <div className="research-data-row">
                            <dt>Events</dt>
                            <dd>{labels(point.structure.events)}</dd>
                          </div>
                        </dl>
                      </ResearchDataSection>
                    )}
                    {point?.ema_flip && flipStatistics && (
                      <ResearchDataSection title="EMA Flip">
                        <dl>
                          <div className="research-data-row">
                            <dt>State</dt>
                            <dd>
                              {point.ema_flip.state}{' '}
                              {point.ema_flip.direction === 'up'
                                ? '· Bullish'
                                : point.ema_flip.direction === 'down'
                                  ? '· Bearish'
                                  : ''}
                            </dd>
                          </div>
                          <div className="research-data-row">
                            <dt>EMA targets crossed</dt>
                            <dd>{point.ema_flip.crossed.join(', ') || '—'}</dd>
                          </div>
                          {row('Elapsed bars', point.ema_flip.age)}
                          <div className="research-data-row">
                            <dt>Conditions</dt>
                            <dd>{labels(point.ema_flip.conditions)}</dd>
                          </div>
                          <div className="research-data-row">
                            <dt>Historical outcomes</dt>
                            <dd>
                              {flipStatistics.successful} / {flipStatistics.evaluated} met target ·{' '}
                              {flipStatistics.pending} pending · {flipStatistics.unavailable}{' '}
                              unavailable
                            </dd>
                          </div>
                          <div className="research-data-row">
                            <dt>Success rate</dt>
                            <dd>
                              {flipStatistics.success_rate_percent === null
                                ? 'No evaluated signals'
                                : `${format(flipStatistics.success_rate_percent)}%`}
                            </dd>
                          </div>
                        </dl>
                        <p className="research-data-note">
                          Stored history · {flipStatistics.target_percent}% directional target at
                          the close {flipStatistics.outcome_bars} bars later.
                        </p>
                      </ResearchDataSection>
                    )}
                    {(point?.patterns || point?.regimes || comparisonTimeframe) && (
                      <ResearchDataSection title="Patterns and regimes">
                        <dl>
                          <div className="research-data-row">
                            <dt>Patterns</dt>
                            <dd>{labels(point?.patterns)}</dd>
                          </div>
                          <div className="research-data-row">
                            <dt>Market regimes</dt>
                            <dd>{labels(point?.regimes)}</dd>
                          </div>
                          {comparisonTimeframe && (
                            <div className="research-data-row">
                              <dt>{comparisonTimeframe} EMA alignment</dt>
                              <dd>{point?.higher_alignment ?? 'Unavailable / warming up'}</dd>
                            </div>
                          )}
                        </dl>
                      </ResearchDataSection>
                    )}
                    <ResearchDataSection label="Bollinger Bands" title="BB · 20 SMA · 2σ">
                      <dl>
                        {row('Basis', point?.bb_basis, 'research-ema')}
                        {row('Upper', point?.bb_upper, 'research-band')}
                        {row('Lower', point?.bb_lower, 'research-band')}
                      </dl>
                    </ResearchDataSection>
                    <p className="research-data-note">
                      — means missing data or indicator warm-up. EMA uses an SMA seed; BB uses close
                      prices and population standard deviation. Values follow stored bars, not live
                      TV quotes.
                    </p>
                  </>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
