import { lazy, Suspense, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchStoredSeries, seriesKey } from '../services/market';
import {
  listArchive,
  saveArchive,
  simulateBacktest,
  type BacktestMetrics,
  type BacktestRequest,
  type BacktestResult,
  type BacktestStrategy,
  type SavedBacktest,
  type SavedStrategy,
} from '../services/backtesting';

const BacktestChart = lazy(() =>
  import('../components/chart/BacktestChart').then((module) => ({ default: module.BacktestChart })),
);

const defaultStrategy: BacktestStrategy = {
  entry: 'ema_cross',
  exit: 'ema_cross',
  fast: 5,
  slow: 20,
  atr_period: 20,
  stop: 'fixed',
  stop_percent: 3,
  atr_multiple: 2,
  target: 'reward_risk',
  target_percent: 6,
  reward_risk: 2,
  sizing: 'cash',
  allocation_percent: 100,
  risk_percent: 1,
};

const signalOptions = [
  ['ema_cross', 'EMA crossover'],
  ['ema_alignment', 'EMA alignment transition'],
  ['ema_flip', 'Confirmed EMA Flip'],
] as const;
const metricLabels = [
  ['net_profit', 'Net profit'],
  ['total_return_percent', 'Total return (%)'],
  ['win_rate_percent', 'Win rate (%)'],
  ['profit_factor', 'Profit factor'],
  ['max_drawdown_percent', 'Maximum drawdown (%)'],
  ['realized_risk_reward', 'Realized risk/reward'],
  ['expectancy', 'Expectancy per trade'],
  ['sharpe', 'Sharpe'],
  ['sortino', 'Sortino'],
  ['total_trades', 'Total trades'],
  ['maximum_consecutive_losses', 'Maximum consecutive losses'],
  ['average_holding_bars', 'Average holding bars'],
  ['total_commission', 'Commission'],
  ['total_spread_slippage', 'Spread and slippage'],
] as const;

const localTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kuala_Lumpur',
  dateStyle: 'medium',
  timeStyle: 'short',
});
const formatTime = (time: string) => localTime.format(new Date(time));
const displayNumber = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
const formatNumber = (value: number | null | undefined) =>
  value == null ? '—' : displayNumber.format(value);
const exitReasons = {
  stop: 'Stop loss',
  target: 'Take profit',
  signal: 'Signal',
  end_of_range: 'End of range',
};

function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max,
  step = 'any',
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number | 'any';
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        required
        value={Number.isNaN(value) ? '' : value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </label>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

function MetricsTable({ columns }: { columns: { name: string; metrics: BacktestMetrics }[] }) {
  return (
    <div className="backtest-table">
      <table>
        <thead>
          <tr>
            <th scope="col">Metric</th>
            {columns.map(({ name }, i) => (
              <th scope="col" key={i}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {metricLabels.map(([key, label]) => (
            <tr key={key}>
              <th scope="row">{label}</th>
              {columns.map(({ metrics }, i) => (
                <td key={i}>{formatNumber(metrics[key])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ResultDetails({
  result,
  comparison,
  children,
}: {
  result: BacktestResult;
  comparison?: SavedBacktest;
  children: ReactNode;
}) {
  const params = result.parameters;
  function exportResult() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }),
    );
    const download = document.createElement('a');
    download.href = url;
    download.download = `zyrels-backtest-${result.data_fingerprint.slice(0, 12)}.json`;
    download.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section aria-label="Backtest results" className="backtest-results">
      <header className="backtest-result-heading">
        <div>
          <h2>Results</h2>
          <p className="card-note">
            {params.provider_id} · {params.timeframe} · {params.price_basis.replaceAll('_', ' ')} ·{' '}
            {params.start} to {params.end} UTC · Engine v{result.strategy_version}
          </p>
        </div>
        <button type="button" className="button button-ghost" onClick={exportResult}>
          Export JSON
        </button>
      </header>
      {children}
      <Suspense fallback={<p role="status">Loading charts…</p>}>
        <BacktestChart result={result} />
      </Suspense>
      <div className="backtest-highlights" aria-label="Performance summary">
        {[
          ['Net profit', result.metrics.net_profit],
          ['Return (%)', result.metrics.total_return_percent],
          ['Max drawdown (%)', result.metrics.max_drawdown_percent],
          ['Trades', result.metrics.total_trades],
        ].map(([label, value]) => (
          <div key={String(label)}>
            <span>{label}</span>
            <strong>{formatNumber(value as number | null)}</strong>
          </div>
        ))}
      </div>
      <details>
        <summary>All performance metrics</summary>
        <MetricsTable
          columns={[
            { name: 'Selected run', metrics: result.metrics },
            ...(comparison ? [{ name: comparison.name, metrics: comparison.result.metrics }] : []),
          ]}
        />
        <p className="card-note">
          Monetary metrics use the series currency.{' '}
          {result.metrics.periods_per_year === 1
            ? 'Sharpe and Sortino are per observed bar.'
            : `Sharpe and Sortino use ${result.metrics.periods_per_year} bars per year.`}
        </p>
      </details>
      {comparison && comparison.result.data_fingerprint !== result.data_fingerprint && (
        <p className="card-note">
          Selected runs use different input data. Compare data ranges, timeframes and currencies in
          their run details.
        </p>
      )}
      {result.validation.length > 0 && (
        <details>
          <summary>Holdout results</summary>
          <p className="card-note">Fixed strategy settings · Independent capital per segment.</p>
          <MetricsTable
            columns={result.validation.map((fold) => ({
              name: `${fold.name} · ${fold.start.slice(0, 10)} to ${fold.end.slice(0, 10)}`,
              metrics: fold.metrics,
            }))}
          />
        </details>
      )}
      <details>
        <summary>Trade history ({result.trades.length})</summary>
        {result.trades.length ? (
          <div className="backtest-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Signal · MYT</th>
                  <th scope="col">Entry · MYT</th>
                  <th scope="col">Exit · MYT</th>
                  <th scope="col">Quantity</th>
                  <th scope="col">Net P/L</th>
                  <th scope="col">Return (%)</th>
                  <th scope="col">Commission</th>
                  <th scope="col">Spread / slip</th>
                  <th scope="col">Reason</th>
                </tr>
              </thead>
              <tbody>
                {result.trades.map((trade) => (
                  <tr key={trade.entry_time}>
                    <td>{formatTime(trade.signal_time)}</td>
                    <td>
                      {formatTime(trade.entry_time)} · {formatNumber(trade.entry_price)}
                    </td>
                    <td>
                      {formatTime(trade.exit_time)} · {formatNumber(trade.exit_price)}
                    </td>
                    <td>{formatNumber(trade.quantity)}</td>
                    <td>{formatNumber(trade.pnl)}</td>
                    <td>{formatNumber(trade.return_percent)}</td>
                    <td>{formatNumber(trade.commission)}</td>
                    <td>{formatNumber(trade.spread_slippage)}</td>
                    <td>{exitReasons[trade.reason]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No trades matched the selected rules in this range.</p>
        )}
      </details>
      <details>
        <summary>Run provenance</summary>
        <p className="card-note">SHA-256 · {result.data_fingerprint}</p>
        <p className="card-note">
          {result.input_bars} input bars · {result.warmup_bars} before requested range
        </p>
        <pre>{JSON.stringify(params, null, 2)}</pre>
      </details>
    </section>
  );
}

export function BacktestingPage() {
  const queryClient = useQueryClient();
  const catalog = useQuery({
    queryKey: ['market', 'series'],
    queryFn: fetchStoredSeries,
    retry: false,
  });
  const strategies = useQuery({
    queryKey: ['backtesting', 'strategies'],
    queryFn: () => listArchive('strategies'),
    retry: false,
  });
  const runs = useQuery({
    queryKey: ['backtesting', 'runs'],
    queryFn: () => listArchive('runs'),
    retry: false,
  });
  const [selection, setSelection] = useState('');
  const [dates, setDates] = useState({ start: '', end: '' });
  const [strategy, setStrategy] = useState(defaultStrategy);
  const [name, setName] = useState('EMA crossover');
  const [version, setVersion] = useState<SavedStrategy>();
  const [capital, setCapital] = useState(10000);
  const [commission, setCommission] = useState(5);
  const [spread, setSpread] = useState(2);
  const [slippage, setSlippage] = useState(2);
  const [holdout, setHoldout] = useState(30);
  const [folds, setFolds] = useState(1);
  const [viewRun, setViewRun] = useState('');
  const [compareRun, setCompareRun] = useState('');
  const [notice, setNotice] = useState('');

  const selected = catalog.data?.find((item) => seriesKey(item) === selection);
  const savedRun = runs.data?.find((item) => item.id === viewRun);
  const comparison = runs.data?.find((item) => item.id === compareRun && item.id !== viewRun);
  const run = useMutation({
    mutationFn: async ({
      config,
      label,
      snapshot,
    }: {
      config: BacktestRequest;
      label: string;
      snapshot?: SavedStrategy;
    }): Promise<SavedBacktest> => ({
      id: crypto.randomUUID(),
      name: label,
      saved_at: new Date().toISOString(),
      result: await simulateBacktest(config),
      strategy_snapshot: snapshot,
    }),
    onSuccess: () => {
      setViewRun('');
      setNotice('');
    },
  });
  const saveStrategy = useMutation({
    mutationFn: async () => {
      const saved = {
        id: crypto.randomUUID(),
        name: name.trim(),
        strategy,
        saved_at: new Date().toISOString(),
      };
      await saveArchive('strategies', saved);
      return saved;
    },
    onSuccess: (saved) => {
      setVersion(saved);
      setNotice('Strategy version saved.');
      void queryClient.invalidateQueries({ queryKey: ['backtesting', 'strategies'] });
    },
  });
  const saveRun = useMutation({
    mutationFn: (entry: SavedBacktest) => saveArchive('runs', entry),
    onSuccess: () => {
      setNotice('Run archived.');
      void queryClient.invalidateQueries({ queryKey: ['backtesting', 'runs'] });
    },
  });
  const result = savedRun?.result ?? run.data?.result;
  const activeRun = savedRun ?? run.data;
  const savedCurrentRun = runs.data?.some((item) => item.id === activeRun?.id);

  function updateStrategy<K extends keyof BacktestStrategy>(key: K, value: BacktestStrategy[K]) {
    setVersion(undefined);
    setStrategy((current) => ({ ...current, [key]: value }));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    run.mutate({
      config: {
        instrument_id: Number(selected.instrument_id),
        provider_id: selected.provider_id,
        timeframe: selected.timeframe,
        price_basis: selected.price_basis,
        start: dates.start,
        end: dates.end,
        capital,
        commission_bps: commission,
        spread_bps: spread,
        slippage_bps: slippage,
        holdout_percent: holdout,
        validation_folds: holdout ? folds : 1,
        strategy,
      },
      label: `${name.trim() || 'Strategy'} · ${selected.symbol} ${selected.timeframe} · ${selected.currency}`,
      snapshot: version,
    });
  }

  return (
    <div className="backtesting-page">
      <header>
        <div className="backtest-result-heading">
          <h1>Backtesting</h1>
        </div>
        <p className="card-note">
          Choose a market, set the rules, then review simulated trades and returns.
        </p>
      </header>
      {catalog.isPending && <p role="status">Loading stored series…</p>}
      {catalog.error && <p role="alert">{catalog.error.message}</p>}
      {catalog.data?.length === 0 && (
        <p>No stored OHLCV. Load history from Settings to enable simulation.</p>
      )}
      <div className="backtesting-workspace">
        <form className="backtesting-form" onSubmit={submit}>
          <fieldset>
            <legend>Market &amp; dates</legend>
            <label className="backtest-wide">
              Market / timeframe
              <select
                required
                value={selection}
                onChange={(event) => {
                  const key = event.target.value;
                  const item = catalog.data?.find((row) => seriesKey(row) === key);
                  setSelection(key);
                  setDates({
                    start: item?.first_time.slice(0, 10) ?? '',
                    end: item?.last_time.slice(0, 10) ?? '',
                  });
                }}
              >
                <option value="">Choose a stored market</option>
                {catalog.data?.map((item) => (
                  <option key={seriesKey(item)} value={seriesKey(item)}>
                    {item.symbol} · {item.timeframe} · {item.provider_id} · {item.price_basis} ·{' '}
                    {item.currency}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Start date · UTC
              <input
                required
                type="date"
                value={dates.start}
                min={selected?.first_time.slice(0, 10)}
                max={dates.end || undefined}
                onChange={(event) => setDates({ ...dates, start: event.target.value })}
              />
            </label>
            <label>
              End date · UTC
              <input
                required
                type="date"
                value={dates.end}
                min={dates.start || undefined}
                max={selected?.last_time.slice(0, 10)}
                onChange={(event) => setDates({ ...dates, end: event.target.value })}
              />
            </label>
          </fieldset>
          <fieldset>
            <legend>Strategy rules</legend>
            <label>
              Strategy name
              <input
                maxLength={100}
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setVersion(undefined);
                }}
              />
            </label>
            <label>
              Load saved version
              <select
                value={version?.id ?? ''}
                onChange={(event) => {
                  const saved = strategies.data?.find((item) => item.id === event.target.value);
                  setVersion(saved);
                  if (saved) {
                    setName(saved.name);
                    setStrategy(saved.strategy);
                  }
                }}
              >
                <option value="">Editing draft</option>
                {strategies.data?.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {formatTime(item.saved_at)}
                  </option>
                ))}
              </select>
            </label>
            <p className="backtest-field-note backtest-wide">
              Buy when the entry rule confirms. Exit signals execute at the next open.
            </p>
            <Choice
              label="Entry signal"
              value={strategy.entry}
              options={signalOptions}
              onChange={(value) => updateStrategy('entry', value)}
            />
            <Choice
              label="Exit signal"
              value={strategy.exit}
              options={[...signalOptions, ['risk_only', 'Risk controls only']]}
              onChange={(value) => updateStrategy('exit', value)}
            />
            {(strategy.entry === 'ema_cross' || strategy.exit === 'ema_cross') && (
              <>
                <NumberField
                  label="Fast EMA"
                  value={strategy.fast}
                  min={2}
                  max={strategy.slow - 1}
                  step={1}
                  onChange={(value) => updateStrategy('fast', value)}
                />
                <NumberField
                  label="Slow EMA"
                  value={strategy.slow}
                  min={strategy.fast + 1}
                  max={500}
                  step={1}
                  onChange={(value) => updateStrategy('slow', value)}
                />
              </>
            )}
            <h3 className="backtest-form-subheading">Risk &amp; exits</h3>
            <Choice
              label="Stop loss"
              value={strategy.stop}
              options={[
                ['fixed', 'Fixed percentage'],
                ['atr', 'ATR multiple'],
                ['structure', 'Confirmed support'],
              ]}
              onChange={(value) => updateStrategy('stop', value)}
            />
            {strategy.stop === 'fixed' && (
              <NumberField
                label="Stop (%)"
                value={strategy.stop_percent}
                min={0.01}
                max={99.99}
                onChange={(value) => updateStrategy('stop_percent', value)}
              />
            )}
            {strategy.stop === 'atr' && (
              <>
                <NumberField
                  label="ATR period"
                  value={strategy.atr_period}
                  min={2}
                  max={500}
                  step={1}
                  onChange={(value) => updateStrategy('atr_period', value)}
                />
                <NumberField
                  label="ATR multiple"
                  value={strategy.atr_multiple}
                  min={0.01}
                  max={50}
                  onChange={(value) => updateStrategy('atr_multiple', value)}
                />
              </>
            )}
            <Choice
              label="Take profit"
              value={strategy.target}
              options={[
                ['fixed', 'Fixed percentage'],
                ['reward_risk', 'Reward / risk'],
                ['dynamic', 'Dynamic resistance'],
                ['none', 'Off'],
              ]}
              onChange={(value) => updateStrategy('target', value)}
            />
            {strategy.target === 'fixed' && (
              <NumberField
                label="Target (%)"
                value={strategy.target_percent}
                min={0.01}
                max={1000}
                onChange={(value) => updateStrategy('target_percent', value)}
              />
            )}
            {strategy.target === 'reward_risk' && (
              <NumberField
                label="Reward / risk multiple"
                value={strategy.reward_risk}
                min={0.01}
                max={100}
                onChange={(value) => updateStrategy('reward_risk', value)}
              />
            )}
            <p className="backtest-field-note backtest-wide">
              If stop and target touch in one candle, the stop executes first.
            </p>
            <Choice
              label="Position sizing"
              value={strategy.sizing}
              options={[
                ['cash', 'Percent of available cash'],
                ['risk', 'Percent at risk'],
              ]}
              onChange={(value) => updateStrategy('sizing', value)}
            />
            {strategy.sizing === 'cash' ? (
              <NumberField
                label="Cash allocation (%)"
                value={strategy.allocation_percent}
                min={0.01}
                max={100}
                onChange={(value) => updateStrategy('allocation_percent', value)}
              />
            ) : (
              <NumberField
                label="Risk per position (%)"
                value={strategy.risk_percent}
                min={0.01}
                max={100}
                onChange={(value) => updateStrategy('risk_percent', value)}
              />
            )}
            <button
              type="button"
              className="button button-ghost"
              disabled={!name.trim() || !!version || saveStrategy.isPending}
              onClick={(event) => {
                // Dataset and simulation fields are independent of a saved strategy version.
                const controls = event.currentTarget.closest('fieldset')?.querySelectorAll('input');
                if (
                  [...(controls ?? [])].every((input) => input.reportValidity()) &&
                  Object.values(strategy).every(
                    (value) => typeof value !== 'number' || Number.isFinite(value),
                  )
                )
                  saveStrategy.mutate();
              }}
            >
              Save strategy version
            </button>
          </fieldset>
          <fieldset>
            <legend>Capital &amp; trading costs</legend>
            <NumberField
              label="Initial capital"
              value={capital}
              min={1}
              max={1e12}
              onChange={setCapital}
            />
            <NumberField
              label="Commission per side (bps)"
              value={commission}
              max={500}
              onChange={setCommission}
            />
            <NumberField label="Full spread (bps)" value={spread} max={500} onChange={setSpread} />
            <NumberField
              label="Slippage per side (bps)"
              value={slippage}
              max={500}
              onChange={setSlippage}
            />
            <p className="backtest-field-note backtest-wide">
              1 bp = 0.01%. Commission and slippage apply on entry and exit.
            </p>
          </fieldset>
          <fieldset>
            <legend>Time validation</legend>
            <p className="backtest-field-note backtest-wide">
              Reserve the last part of the history for testing. Each fold starts with fresh capital
              and the same rules.
            </p>
            <NumberField
              label="Holdout history (%)"
              value={holdout}
              max={80}
              step={1}
              onChange={setHoldout}
            />
            {holdout > 0 && (
              <NumberField
                label="Test segments"
                value={folds}
                min={1}
                max={5}
                step={1}
                onChange={setFolds}
              />
            )}
          </fieldset>
          <div className="backtest-run-action">
            <p className="backtest-field-note">
              {selected
                ? `${selected.symbol} · ${selected.timeframe} · ${selected.currency}`
                : 'Choose a market to enable simulation.'}
            </p>
            <button
              type="submit"
              className="button button-primary backtest-run-button"
              disabled={!selected || run.isPending}
            >
              {run.isPending ? 'Running…' : 'Run backtest'}
            </button>
          </div>
        </form>
        <div className="backtest-output">
          {!result && !run.isPending && (
            <section className="backtest-empty">
              <h2>Your backtest results</h2>
              <p>
                Choose a market and date range, then select <strong>Run backtest</strong>.
              </p>
              <p className="card-note">
                Review price and trade markers, portfolio equity, drawdown and trading costs here.
              </p>
            </section>
          )}
          {run.isPending && <p role="status">Calculating fills, costs and performance…</p>}
          {run.error && <p role="alert">{run.error.message}</p>}
          {(strategies.error || runs.error || saveRun.error || saveStrategy.error) && (
            <p role="alert">
              Browser archive unavailable ·{' '}
              {(strategies.error ?? runs.error ?? saveRun.error ?? saveStrategy.error)?.message}
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
          {(result || !!runs.data?.length) && (
            <div className="backtest-archive">
              <label>
                View archived run
                <select
                  value={viewRun}
                  onChange={(event) => {
                    setViewRun(event.target.value);
                    setCompareRun('');
                  }}
                >
                  <option value="">
                    {run.data ? 'Current simulation' : 'Select an archived run'}
                  </option>
                  {runs.data?.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {formatTime(item.saved_at)}
                    </option>
                  ))}
                </select>
              </label>
              {result && (
                <label>
                  Compare with archived run
                  <select
                    value={compareRun}
                    onChange={(event) => setCompareRun(event.target.value)}
                  >
                    <option value="">No comparison</option>
                    {runs.data
                      ?.filter((item) => item.id !== activeRun?.id)
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} · {formatTime(item.saved_at)}
                        </option>
                      ))}
                  </select>
                </label>
              )}
            </div>
          )}
          {result && activeRun && (
            <ResultDetails result={result} comparison={comparison}>
              <div className="backtest-result-heading">
                <strong>{activeRun.name}</strong>
                <button
                  type="button"
                  className="button button-ghost"
                  disabled={saveRun.isPending || savedCurrentRun}
                  onClick={() => saveRun.mutate(activeRun)}
                >
                  {savedCurrentRun ? 'Archived' : 'Archive run'}
                </button>
              </div>
            </ResultDetails>
          )}
        </div>
      </div>
    </div>
  );
}
