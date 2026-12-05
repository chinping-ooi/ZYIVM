import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchCandles, fetchIndicators, fetchStoredSeries, seriesKey } from '../../services/market';
import { tradingViewSymbol, widgetInterval } from './tradingView';

const format = (value: unknown, digits = 2) =>
  typeof value === 'number' && Number.isFinite(value)
    ? value.toLocaleString('en-US', { maximumFractionDigits: digits })
    : '—';
const localTime = (time: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', ...options }).format(
    new Date(time),
  );

/** Research data only: native TradingView crosshair and indicator state are not accessible. */
export function ResearchDataWindow({ symbol, interval }: { symbol: string; interval: string }) {
  const [chosen, setChosen] = useState('');
  const [barTime, setBarTime] = useState('');
  const catalog = useQuery({
    queryKey: ['market', 'series'],
    queryFn: fetchStoredSeries,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const candidates =
    catalog.data?.filter(
      (series) =>
        tradingViewSymbol(series.symbol, series.exchange) === symbol &&
        widgetInterval(series.timeframe) === interval,
    ) ?? [];
  // Multiple sources/bases must be selected explicitly; never silently substitute one.
  const selected =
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
    queryKey: ['research-window', 'indicators', key, selected?.last_time],
    queryFn: () => fetchIndicators(selected!),
    enabled: !!selected,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const closed = candles.data?.filter((bar) => bar.is_closed) ?? [];
  const bar = closed.find((row) => row.open_time === barTime) ?? closed.at(-1);
  const point = indicators.data?.find((row) => row.open_time === bar?.open_time);
  const change = bar ? bar.close - bar.open : null;
  const percent = bar && bar.open !== 0 && change !== null ? (change / bar.open) * 100 : null;
  const priceDigits = ['NASDAQ', 'NYSE', 'AMEX', 'MYX'].includes(symbol.split(':')[0]) ? 2 : 5;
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
      <p className="research-data-note">
        Zyrels stored data · App selection {symbol} · {interval}. Independent of the TV chart and
        crosshair.
      </p>
      {catalog.isPending && <p role="status">Loading research series…</p>}
      {catalog.error && <p role="alert">{catalog.error.message}</p>}
      {catalog.data && candidates.length === 0 && (
        <p>No stored research series for this app symbol and timeframe. Sync it on Data first.</p>
      )}
      {candidates.length > 1 && (
        <label>
          Research source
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
        </label>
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
              <label>
                Research candle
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
              </label>
              <dl className="research-data-group">
                <div className="research-data-row">
                  <dt>Date</dt>
                  <dd>{localTime(bar.open_time, { dateStyle: 'medium' })}</dd>
                </div>
                <div className="research-data-row">
                  <dt>Time · UTC+8</dt>
                  <dd>{localTime(bar.open_time, { timeStyle: 'short' })}</dd>
                </div>
              </dl>
              <section className="research-data-group" aria-label="OHLCV">
                <h3>
                  {selected.symbol} · {selected.timeframe} · {selected.provider_id}
                </h3>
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
              </section>
              {indicators.isPending && <p role="status">Calculating Python indicators…</p>}
              {indicators.error && <p role="alert">{indicators.error.message}</p>}
              {indicators.data && (
                <>
                  <section className="research-data-group" aria-label="EMA values">
                    <h3>EMA 20 / 50 / 100 / 200</h3>
                    <dl>
                      {[20, 50, 100, 200].map((period) =>
                        row(`EMA ${period}`, point?.[`ema_${period}`], 'research-ema'),
                      )}
                    </dl>
                  </section>
                  <section className="research-data-group" aria-label="Bollinger Bands">
                    <h3>BB · 20 SMA · 2σ</h3>
                    <dl>
                      {row('Basis', point?.bb_basis, 'research-ema')}
                      {row('Upper', point?.bb_upper, 'research-band')}
                      {row('Lower', point?.bb_lower, 'research-band')}
                    </dl>
                  </section>
                  <p className="research-data-note">
                    — means missing data or indicator warm-up. EMA uses an SMA seed; BB uses close
                    prices and population standard deviation. Values follow stored bars, not live TV
                    quotes.
                  </p>
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
