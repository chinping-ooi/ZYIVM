import { useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { tradingViewSymbol, widgetInterval } from '../components/chart/tradingView';
import { TIMEFRAMES } from '../constants/market';
import { seriesKey } from '../services/market';
import {
  deleteScreen,
  fetchSavedScreens,
  filterRangeError,
  runScreen,
  saveScreen,
  type ScreenFilters,
  type ScreenResult,
  type ScreenRow,
} from '../services/screener';
import { useScreener } from '../stores/screener';
import { useWorkspace } from '../stores/workspace';

const klTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kuala_Lumpur',
  dateStyle: 'medium',
  timeStyle: 'short',
});
const numberFormat = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
const formatNumber = (value: number | null | undefined) =>
  value == null ? 'N/A' : numberFormat.format(value);
const formatTime = (value: string | null) =>
  value ? `${klTime.format(new Date(value))} KL` : 'N/A';

const markets = [
  ['', 'All synced markets · 全部已同步市场'],
  ['us_stock', 'US stocks · 美股'],
  ['my_stock', 'Malaysia stocks · 马股'],
  ['other', 'Other synced assets · 其他已同步资产'],
] as const;
const trends = [
  ['', 'Any trend · 不限趋势'],
  ['bullish', 'Bullish EMA alignment'],
  ['bearish', 'Bearish EMA alignment'],
  ['mixed', 'Mixed EMA alignment'],
] as const;
const emaStates = [
  ['', 'Any EMA status · 不限'],
  ['price_above_ema20', 'Close above EMA20'],
  ['price_below_ema20', 'Close below EMA20'],
  ['crossed_above', 'EMA5 crossed above on the latest bar'],
  ['crossed_below', 'EMA5 crossed below on the latest bar'],
] as const;
const bases = [
  ['', 'Any stored price basis'],
  ['split_adjusted', 'Split adjusted'],
  ['raw', 'Raw'],
  ['total_return_adjusted', 'Total return'],
  ['bid', 'Bid'],
  ['ask', 'Ask'],
  ['mid', 'Mid'],
] as const;
const sorts = [
  ['symbol', 'Symbol'],
  ['close', 'Close'],
  ['rsi', 'RSI'],
  ['volume', 'Volume'],
  ['volatility', 'ATR %'],
  ['as_of', 'Bar time'],
] as const;
const metricLabels: [string, string][] = [
  ['market_cap', 'Mkt cap'],
  ['pe', 'P/E'],
  ['pb', 'P/B'],
  ['ps', 'P/S'],
  ['revenue_growth_percent', 'Growth %'],
  ['profit_margin_percent', 'Margin %'],
  ['roe_percent', 'ROE %'],
  ['debt_to_equity', 'D/E'],
];
const statusText: Record<string, string> = {
  history_limit: 'History exceeds 10000 bars',
  no_closed_bar: 'No closed bar',
  invalid: 'Indicator input invalid',
  ready: 'Ready',
};
const fundamentalText: Record<string, string> = {
  matched: 'Annual statement',
  missing: 'No statement for this symbol',
  ambiguous: 'Multiple providers, not mixed',
  invalid: 'Snapshot could not be read',
  no_annual: 'No eligible annual report',
};

function optionalNumber(value: string): number | null {
  if (value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  onChange: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([key, name]) => (
          <option key={key || 'any'} value={key}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Bound({
  label,
  low,
  high,
  onLow,
  onHigh,
}: {
  label: string;
  low: number | null;
  high: number | null;
  onLow: (value: number | null) => void;
  onHigh: (value: number | null) => void;
}) {
  return (
    <>
      <label>
        {label} min
        <input
          type="number"
          value={low ?? ''}
          step="any"
          onChange={(event) => onLow(optionalNumber(event.target.value))}
        />
      </label>
      <label>
        {label} max
        <input
          type="number"
          value={high ?? ''}
          step="any"
          onChange={(event) => onHigh(optionalNumber(event.target.value))}
        />
      </label>
    </>
  );
}

function fundamentals(row: ScreenRow): string {
  const summary = fundamentalText[row.fundamental_status] ?? row.fundamental_status;
  if (row.fundamental_status !== 'matched') return summary;
  const ratios = metricLabels
    .map(([key, label]) => `${label} ${formatNumber(row.fundamental_metrics[key])}`)
    .join(' · ');
  return `${row.fundamental_currency ?? ''} ${ratios}`.trim();
}

function Results({
  title,
  rows,
  onOpenChart,
}: {
  title: string;
  rows: ScreenRow[];
  onOpenChart: (row: ScreenRow) => void;
}) {
  if (!rows.length) return null;
  return (
    <div className="screener-table">
      <h2>{title}</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Symbol</th>
            <th scope="col">Market</th>
            <th scope="col">Source</th>
            <th scope="col">Bar time</th>
            <th scope="col">Close</th>
            <th scope="col">RSI</th>
            <th scope="col">Volume</th>
            <th scope="col">ATR %</th>
            <th scope="col">Trend</th>
            <th scope="col">Fundamentals</th>
            <th scope="col">Missing</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const chartSymbol = tradingViewSymbol(row.symbol, row.exchange);
            return (
              <tr key={`${row.instrument_id}|${row.provider_id}|${row.price_basis}`}>
                <td>
                  <button
                    type="button"
                    className="button button-ghost"
                    disabled={!chartSymbol}
                    aria-label={
                      chartSymbol
                        ? `Open ${chartSymbol} chart`
                        : `${row.symbol} has no TradingView mapping`
                    }
                    onClick={() => onOpenChart(row)}
                  >
                    {row.symbol}
                  </button>
                  <Link to={`/analysis?series=${encodeURIComponent(seriesKey(row))}`}>
                    Analysis
                  </Link>
                </td>
                <td>
                  {row.market}
                  <small>{row.exchange}</small>
                </td>
                <td>
                  {row.provider_id}
                  <small>
                    {row.timeframe} · {row.price_basis.replaceAll('_', ' ')}
                  </small>
                </td>
                <td>{formatTime(row.as_of)}</td>
                <td>{formatNumber(row.close)}</td>
                <td>{formatNumber(row.rsi)}</td>
                <td>{formatNumber(row.volume)}</td>
                <td>{formatNumber(row.volatility_percent)}</td>
                <td>{row.trend ?? statusText[row.status] ?? 'N/A'}</td>
                <td className="screener-wrap">
                  {fundamentals(row)}
                  {row.fundamental_period_end && (
                    <small>
                      Period {row.fundamental_period_end} · published {row.fundamental_published} ·{' '}
                      {row.fundamental_provider}
                    </small>
                  )}
                </td>
                <td className="screener-wrap">{row.missing.join(', ') || '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Scope({ result }: { result: ScreenResult }) {
  const { scope, engine } = result;
  return (
    <p className="card-note">
      Synced {scope.synced_series} · Evaluated {scope.evaluated_series} · Matched{' '}
      {scope.matched_count} · Missing data {scope.incomplete_count} · Outside filters{' '}
      {scope.excluded_count}. Timeframe {scope.timeframe}. Indicator period {scope.indicator_period}
      . Financial as-of {scope.fundamental_as_of} UTC. Screened {formatTime(scope.evaluated_at)}.
      Engine indicators {engine.indicators}, EMA {engine.ema_intelligence}, fundamentals{' '}
      {engine.fundamentals}. {scope.note}
    </p>
  );
}

export function ScreenerPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { draft, submitted, screenName, setDraft, setScreenName, submit, applySaved } =
    useScreener();
  const setChartSelection = useWorkspace((state) => state.setChartSelection);
  const setSidebarPanel = useWorkspace((state) => state.setSidebarPanel);
  const [formError, setFormError] = useState('');
  const screens = useQuery({
    queryKey: ['screener', 'screens'],
    queryFn: fetchSavedScreens,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const result = useQuery({
    queryKey: ['screener', 'run', submitted],
    queryFn: () => runScreen(submitted as ScreenFilters),
    enabled: submitted !== null,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const save = useMutation({
    mutationFn: () => saveScreen(screenName.trim(), draft),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['screener', 'screens'] }),
  });
  const remove = useMutation({
    mutationFn: deleteScreen,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['screener', 'screens'] }),
  });

  function patch(change: Partial<ScreenFilters>) {
    setDraft(change);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const range = filterRangeError(draft);
    if (range || draft.indicator_period < 2 || draft.indicator_period > 500) {
      setFormError(range ?? 'Indicator period must be a whole number from 2 to 500.');
      return;
    }
    setFormError('');
    submit();
  }

  function openChart(row: ScreenRow) {
    const symbol = tradingViewSymbol(row.symbol, row.exchange);
    if (!symbol) return;
    setSidebarPanel(null);
    setChartSelection({ symbol, interval: widgetInterval(row.timeframe) });
    navigate('/');
  }

  let outcome: ReactNode = (
    <p className="screener-empty">
      Screen stored series with the shared calculations. 使用共享计算筛选已同步资产。
    </p>
  );
  if (submitted && result.isPending) {
    outcome = <p role="status">Screening synced series… 正在筛选已同步资产…</p>;
  } else if (result.error) {
    outcome = <p role="alert">{result.error.message}</p>;
  } else if (result.data) {
    const emptyPool = result.data.scope.synced_series === 0;
    const noMatch = result.data.matched.length === 0;
    outcome = (
      <section aria-label="Screen results">
        <Scope result={result.data} />
        {emptyPool && (
          <p>No synced series for this timeframe and source. Sync history in Settings first.</p>
        )}
        {!emptyPool && noMatch && (
          <p>No series matched these filters. Rows with missing inputs are listed separately.</p>
        )}
        <Results title="Matches · 符合条件" rows={result.data.matched} onOpenChart={openChart} />
        <Results
          title="Missing data · 缺少数据"
          rows={result.data.incomplete}
          onOpenChart={openChart}
        />
        <details>
          <summary>Filters not applied · 未启用的条件</summary>
          <ul>
            {result.data.omitted_filters.map((item) => (
              <li key={item.name}>
                <strong>{item.name}.</strong> {item.reason}
              </li>
            ))}
          </ul>
        </details>
      </section>
    );
  }

  return (
    <div className="backtesting-page screener-page">
      <header>
        <h1>Market screener · 市场筛选</h1>
        <p className="card-note">
          Screens synced assets only. Technical values come from the shared indicator engine. Annual
          ratios come from a stored statement whose subject equals the symbol. 仅筛选已同步资产。
        </p>
      </header>
      <form className="backtesting-form" onSubmit={onSubmit}>
        <fieldset>
          <legend>Universe · 范围</legend>
          <Choice
            label="Timeframe"
            value={draft.timeframe}
            options={TIMEFRAMES.map((timeframe) => [timeframe, timeframe])}
            onChange={(timeframe) => patch({ timeframe: timeframe as ScreenFilters['timeframe'] })}
          />
          <Choice
            label="Market"
            value={draft.market ?? ''}
            options={markets}
            onChange={(market) => patch({ market: (market || null) as ScreenFilters['market'] })}
          />
          <label>
            Exchange MIC
            <input
              value={draft.exchange ?? ''}
              maxLength={16}
              onChange={(event) => patch({ exchange: event.target.value || null })}
            />
          </label>
          <label>
            Provider
            <input
              value={draft.provider_id ?? ''}
              maxLength={64}
              onChange={(event) => patch({ provider_id: event.target.value || null })}
            />
          </label>
          <Choice
            label="Price basis"
            value={draft.price_basis ?? ''}
            options={bases}
            onChange={(price_basis) => patch({ price_basis: price_basis || null })}
          />
          <label>
            Symbol or name
            <input
              value={draft.query}
              maxLength={64}
              onChange={(event) => patch({ query: event.target.value })}
            />
          </label>
        </fieldset>
        <fieldset>
          <legend>Technical · 技术面</legend>
          <Choice
            label="Trend"
            value={draft.trend ?? ''}
            options={trends}
            onChange={(trend) => patch({ trend: (trend || null) as ScreenFilters['trend'] })}
          />
          <Choice
            label="EMA status"
            value={draft.ema_status ?? ''}
            options={emaStates}
            onChange={(ema_status) =>
              patch({ ema_status: (ema_status || null) as ScreenFilters['ema_status'] })
            }
          />
          <Bound
            label="RSI"
            low={draft.rsi_min}
            high={draft.rsi_max}
            onLow={(rsi_min) => patch({ rsi_min })}
            onHigh={(rsi_max) => patch({ rsi_max })}
          />
          <Bound
            label="Close"
            low={draft.price_min}
            high={draft.price_max}
            onLow={(price_min) => patch({ price_min })}
            onHigh={(price_max) => patch({ price_max })}
          />
          <Bound
            label="Volume"
            low={draft.volume_min}
            high={draft.volume_max}
            onLow={(volume_min) => patch({ volume_min })}
            onHigh={(volume_max) => patch({ volume_max })}
          />
          <Bound
            label="ATR %"
            low={draft.volatility_min}
            high={draft.volatility_max}
            onLow={(volatility_min) => patch({ volatility_min })}
            onHigh={(volatility_max) => patch({ volatility_max })}
          />
          <label>
            Indicator period
            <input
              type="number"
              required
              min={2}
              max={500}
              step={1}
              value={draft.indicator_period}
              onChange={(event) =>
                patch({
                  indicator_period: Number.isFinite(event.target.valueAsNumber)
                    ? event.target.valueAsNumber
                    : draft.indicator_period,
                })
              }
            />
          </label>
          <p className="card-note backtest-wide">
            RSI and ATR share this period because the shared engine uses one period. EMA alignment
            needs 200 closed bars. 周期与共享引擎一致。
          </p>
        </fieldset>
        <details>
          <summary>Fundamental filters · 基本面条件</summary>
          <fieldset>
            <legend>Latest eligible annual statement</legend>
            <Bound
              label="Market cap"
              low={draft.market_cap_min}
              high={draft.market_cap_max}
              onLow={(market_cap_min) => patch({ market_cap_min })}
              onHigh={(market_cap_max) => patch({ market_cap_max })}
            />
            <Bound
              label="P/E"
              low={draft.pe_min}
              high={draft.pe_max}
              onLow={(pe_min) => patch({ pe_min })}
              onHigh={(pe_max) => patch({ pe_max })}
            />
            <Bound
              label="P/B"
              low={draft.pb_min}
              high={draft.pb_max}
              onLow={(pb_min) => patch({ pb_min })}
              onHigh={(pb_max) => patch({ pb_max })}
            />
            <Bound
              label="P/S"
              low={draft.ps_min}
              high={draft.ps_max}
              onLow={(ps_min) => patch({ ps_min })}
              onHigh={(ps_max) => patch({ ps_max })}
            />
            <Bound
              label="Revenue growth %"
              low={draft.revenue_growth_min}
              high={draft.revenue_growth_max}
              onLow={(revenue_growth_min) => patch({ revenue_growth_min })}
              onHigh={(revenue_growth_max) => patch({ revenue_growth_max })}
            />
            <Bound
              label="Profit margin %"
              low={draft.profit_margin_min}
              high={draft.profit_margin_max}
              onLow={(profit_margin_min) => patch({ profit_margin_min })}
              onHigh={(profit_margin_max) => patch({ profit_margin_max })}
            />
            <Bound
              label="ROE %"
              low={draft.roe_min}
              high={draft.roe_max}
              onLow={(roe_min) => patch({ roe_min })}
              onHigh={(roe_max) => patch({ roe_max })}
            />
            <Bound
              label="Debt/equity"
              low={draft.debt_to_equity_min}
              high={draft.debt_to_equity_max}
              onLow={(debt_to_equity_min) => patch({ debt_to_equity_min })}
              onHigh={(debt_to_equity_max) => patch({ debt_to_equity_max })}
            />
            <label>
              Financial as-of UTC
              <input
                type="date"
                value={draft.fundamental_as_of ?? ''}
                onChange={(event) => patch({ fundamental_as_of: event.target.value || null })}
              />
            </label>
            <p className="card-note backtest-wide">
              Blank uses today UTC. Ratios stay N/A when the statement, annual report or denominator
              is missing. SEC CIK snapshots are not mapped to tickers. 空白表示今天的 UTC 日期。
            </p>
          </fieldset>
        </details>
        <div className="screener-actions">
          <Choice
            label="Sort"
            value={draft.sort}
            options={sorts}
            onChange={(sort) => patch({ sort: sort as ScreenFilters['sort'] })}
          />
          <label className="screener-check">
            <input
              type="checkbox"
              checked={draft.descending}
              onChange={(event) => patch({ descending: event.target.checked })}
            />
            Descending · 降序
          </label>
          <button
            type="submit"
            className="button button-primary button-default"
            disabled={result.isFetching}
          >
            Screen synced assets · 筛选已同步资产
          </button>
        </div>
      </form>
      {formError && <p role="alert">{formError}</p>}
      <section aria-label="Saved screens">
        <h2>Saved screens · 已保存筛选</h2>
        <form
          className="screener-saved"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <label>
            Screen name
            <input
              value={screenName}
              maxLength={80}
              onChange={(event) => setScreenName(event.target.value)}
            />
          </label>
          <button
            type="submit"
            className="button button-outline button-default"
            disabled={save.isPending}
          >
            Save screen
          </button>
        </form>
        {screens.isPending && <p role="status">Loading saved screens…</p>}
        {screens.error && <p role="alert">{screens.error.message}</p>}
        {save.error && <p role="alert">{save.error.message}</p>}
        {remove.error && <p role="alert">{remove.error.message}</p>}
        {screens.data?.length === 0 && <p>No saved screens.</p>}
        <div className="screener-saved">
          {screens.data?.map((screen) => (
            <div key={screen.name}>
              <button
                type="button"
                className="button button-ghost"
                disabled={!screen.valid || !screen.filters}
                onClick={() => screen.filters && applySaved(screen.name, screen.filters)}
              >
                Load {screen.name}
              </button>
              <button
                type="button"
                className="button button-ghost"
                onClick={() => remove.mutate(screen.name)}
              >
                Delete {screen.name}
              </button>
            </div>
          ))}
        </div>
      </section>
      {outcome}
    </div>
  );
}
