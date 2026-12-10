import { useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { tradingViewSymbol, widgetInterval } from '../components/chart/tradingView';
import { TIMEFRAMES, type Timeframe } from '../constants/market';
import { fetchStoredSeries, seriesKey, type StoredSeries } from '../services/market';
import {
  evaluatePrediction,
  fetchPredictionRuns,
  runPrediction,
  type PredictionPoint,
  type PredictionRequest,
  type PredictionRun,
  type RunSummary,
} from '../services/prediction';
import { usePrediction } from '../stores/prediction';
import { useWorkspace } from '../stores/workspace';

const klTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kuala_Lumpur',
  dateStyle: 'medium',
  timeStyle: 'short',
});
const percent = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const formatTime = (value: string | null) =>
  value ? `${klTime.format(new Date(value))} KL` : 'N/A';
const formatPercent = (value: number | null | undefined) =>
  value == null ? 'N/A' : `${percent.format(value * 100)}%`;
const formatShare = (frequency: Record<string, number>) =>
  Object.entries(frequency)
    .map(([name, share]) => `${name} ${percent.format(share * 100)}%`)
    .join(' · ');

function wholeNumber(value: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const number = Number(value);
  return number >= min && number <= max ? number : null;
}

function decimalNumber(value: string, min: number, max: number): number | null {
  if (value.trim() === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) return null;
  return number;
}

function isTimeframe(value: string): value is Timeframe {
  return TIMEFRAMES.some((item) => item === value);
}

function probabilityText(point: PredictionPoint): string {
  if (point.probability_status === 'calibrated' && point.probability != null) {
    return formatPercent(point.probability);
  }
  return 'Not calibrated';
}

export function PredictionPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { draft, setDraft } = usePrediction();
  const setChartSelection = useWorkspace((state) => state.setChartSelection);
  const setSidebarPanel = useWorkspace((state) => state.setSidebarPanel);
  const [formError, setFormError] = useState('');
  const [active, setActive] = useState<PredictionRun | null>(null);
  const series = useQuery({
    queryKey: ['stored-series'],
    queryFn: fetchStoredSeries,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const runs = useQuery({
    queryKey: ['prediction-runs'],
    queryFn: fetchPredictionRuns,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const created = useMutation({
    mutationFn: runPrediction,
    onSuccess: (result) => {
      setActive(result);
      setFormError('');
      void queryClient.invalidateQueries({ queryKey: ['prediction-runs'] });
    },
  });
  const evaluated = useMutation({
    mutationFn: evaluatePrediction,
    onSuccess: (result) => {
      setActive(result);
      setFormError('');
      void queryClient.invalidateQueries({ queryKey: ['prediction-runs'] });
    },
  });
  const selected = series.data?.find((item) => seriesKey(item) === draft.seriesKey) ?? null;
  const horizon = wholeNumber(draft.horizonBars, 1, 500);
  const minTrain = wholeNumber(draft.minTrainLabels, 1, 5000);
  const testBars = wholeNumber(draft.testBars, 1, 500);
  const ready = Boolean(selected && horizon && minTrain && testBars);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!selected || !horizon || !minTrain || !testBars) {
      setFormError('Choose a stored series and enter a horizon, training size and test window.');
      return;
    }
    const body: PredictionRequest = {
      instrument_id: Number(selected.instrument_id),
      provider_id: selected.provider_id,
      timeframe: selected.timeframe,
      price_basis: selected.price_basis,
      target: draft.target,
      horizon_bars: horizon,
      min_train_labels: minTrain,
      test_bars: testBars,
    };
    if (draft.target === 'ema_flip_success') {
      const outcomeTarget = decimalNumber(draft.outcomeTarget, 0.000001, 1000);
      const maximumBars = wholeNumber(draft.maximumBars, 1, 500);
      const separation = decimalNumber(draft.minimumSeparation, 0, 100);
      if (outcomeTarget == null || maximumBars == null || separation == null) {
        setFormError('EMA Flip settings must stay within the specified numeric limits.');
        return;
      }
      body.outcome_target = outcomeTarget;
      body.maximum_bars = maximumBars;
      body.minimum_separation = separation;
      body.strict_order = draft.strictOrder;
    }
    setFormError('');
    created.mutate(body);
  }

  function openChart(symbol: string, exchange: string | null, timeframe: string) {
    const mapped = tradingViewSymbol(symbol, exchange ?? undefined);
    if (!mapped || !isTimeframe(timeframe)) return;
    setSidebarPanel(null);
    setChartSelection({ symbol: mapped, interval: widgetInterval(timeframe) });
    navigate('/');
  }

  let outcome: ReactNode = (
    <p className="screener-empty">
      Run a stored series to record historical frequencies. 对已同步序列记录历史频率。
    </p>
  );
  if (created.isPending || evaluated.isPending) {
    outcome = <p role="status">Reading stored candles… 正在读取已存储K线…</p>;
  } else if (created.error || evaluated.error) {
    outcome = <p role="alert">{(created.error ?? evaluated.error)?.message}</p>;
  } else if (active) {
    outcome = (
      <Result
        run={active}
        series={selected}
        onOpenChart={openChart}
        onEvaluate={() => evaluated.mutate(active.id)}
      />
    );
  }

  return (
    <div className="backtesting-page screener-page">
      <header>
        <h1>Prediction · 预测</h1>
        <p className="card-note">
          Historical frequencies for one stored series. They are not calibrated probabilities and
          they do not place orders. Bars stay in UTC. Times below are Asia/Kuala_Lumpur display
          only. 历史频率不是已校准概率，也不会下单。
        </p>
      </header>
      {series.isPending && <p role="status">Loading stored series… 正在读取已同步序列…</p>}
      {series.error && <p role="alert">{series.error.message}</p>}
      {series.data && series.data.length === 0 && (
        <p className="screener-empty">
          No stored candles. Sync a series before predicting. 没有已存储K线，无法预测。
        </p>
      )}
      <form className="backtesting-form" onSubmit={onSubmit}>
        <fieldset>
          <legend>Series and target · 序列与目标</legend>
          <label className="backtest-wide">
            Stored series · 已同步序列
            <select
              value={draft.seriesKey}
              onChange={(event) => setDraft({ seriesKey: event.target.value })}
            >
              <option value="">Select a stored series</option>
              {series.data?.map((item) => (
                <option key={seriesKey(item)} value={seriesKey(item)}>
                  {item.symbol} · {item.provider_id} · {item.timeframe} · {item.candle_count} bars
                </option>
              ))}
            </select>
          </label>
          <label>
            Target · 目标
            <select
              value={draft.target}
              onChange={(event) =>
                setDraft({
                  target:
                    event.target.value === 'ema_flip_success'
                      ? 'ema_flip_success'
                      : 'price_direction',
                })
              }
            >
              <option value="price_direction">Price direction · 价格方向</option>
              <option value="ema_flip_success">EMA Flip success · EMA Flip 成功</option>
            </select>
          </label>
          <label>
            Horizon bars · 预测跨度
            <input
              inputMode="numeric"
              value={draft.horizonBars}
              onChange={(event) => setDraft({ horizonBars: event.target.value })}
            />
          </label>
          <label>
            Minimum training labels · 最少训练样本
            <input
              inputMode="numeric"
              value={draft.minTrainLabels}
              onChange={(event) => setDraft({ minTrainLabels: event.target.value })}
            />
          </label>
          <label>
            Test bars per fold · 每折测试K线
            <input
              inputMode="numeric"
              value={draft.testBars}
              onChange={(event) => setDraft({ testBars: event.target.value })}
            />
          </label>
          {draft.target === 'ema_flip_success' && (
            <>
              <label>
                Flip target % · 目标涨跌幅
                <input
                  inputMode="decimal"
                  value={draft.outcomeTarget}
                  onChange={(event) => setDraft({ outcomeTarget: event.target.value })}
                />
              </label>
              <label>
                Maximum flip bars
                <input
                  inputMode="numeric"
                  value={draft.maximumBars}
                  onChange={(event) => setDraft({ maximumBars: event.target.value })}
                />
              </label>
              <label>
                Minimum separation %
                <input
                  inputMode="decimal"
                  value={draft.minimumSeparation}
                  onChange={(event) => setDraft({ minimumSeparation: event.target.value })}
                />
              </label>
              <label className="screener-check">
                <input
                  type="checkbox"
                  checked={draft.strictOrder}
                  onChange={(event) => setDraft({ strictOrder: event.target.checked })}
                />
                Strict EMA order
              </label>
            </>
          )}
        </fieldset>
        <p className="card-note">
          Price direction has no written horizon. Neutral means the later close is exactly equal.
          EMA Flip v1.2 specifies 10 bars and a 2% target; enter those values to use the
          specification. Training size and the test window also have no written default.
          价格方向没有规定默认跨度。训练样本数和测试窗口也没有规定默认值。
        </p>
        {formError && <p role="alert">{formError}</p>}
        <button
          className="button button-primary"
          type="submit"
          disabled={!ready || created.isPending}
        >
          Run prediction · 运行预测
        </button>
      </form>
      {outcome}
      <section aria-label="Stored prediction runs">
        <h2>Stored runs · 已保存预测</h2>
        {runs.isPending && <p role="status">Loading stored runs…</p>}
        {runs.error && <p role="alert">{runs.error.message}</p>}
        {runs.data && runs.data.length === 0 && (
          <p className="screener-empty">No stored predictions. 还没有已保存的预测。</p>
        )}
        {runs.data && runs.data.length > 0 && (
          <RunTable
            runs={runs.data}
            onEvaluate={(id) => evaluated.mutate(id)}
            onOpenChart={openChart}
          />
        )}
      </section>
    </div>
  );
}

function Result({
  run,
  series,
  onOpenChart,
  onEvaluate,
}: {
  run: PredictionRun;
  series: StoredSeries | null;
  onOpenChart: (symbol: string, exchange: string | null, timeframe: string) => void;
  onEvaluate: () => void;
}) {
  const symbol = series?.symbol ?? run.symbol;
  const exchange = series?.exchange ?? run.exchange;
  const chartSymbol = symbol ? tradingViewSymbol(symbol, exchange ?? undefined) : null;
  const forward = run.predictions.filter((point) => point.fold == null);
  return (
    <section aria-label="Prediction result">
      <p className="card-note">
        Model {run.model_version}. Candles {run.candle_count}. Out-of-sample labels{' '}
        {run.metrics.test_labels}. Pending {run.metrics.pending}. Evaluated {run.metrics.evaluated}.{' '}
        {run.metrics.probability_note}{' '}
        {run.metrics.sample_warning ?? 'Requested test windows were filled.'} Dataset{' '}
        {run.dataset_version}.
      </p>
      <div className="screener-actions">
        {symbol && chartSymbol && (
          <button
            type="button"
            className="button button-ghost"
            onClick={() => onOpenChart(symbol, exchange, run.timeframe)}
          >
            Open {chartSymbol} chart
          </button>
        )}
        {series && (
          <Link to={`/analysis?series=${encodeURIComponent(seriesKey(series))}`}>Analysis</Link>
        )}
        <button type="button" className="button button-outline" onClick={onEvaluate}>
          Update outcomes · 对照后续K线
        </button>
      </div>
      <div className="screener-table">
        <table>
          <thead>
            <tr>
              <th>Fold</th>
              <th>Train</th>
              <th>Test</th>
              <th>Ties</th>
              <th>Accuracy</th>
              <th>Frequency Brier</th>
              <th>Historical frequency</th>
            </tr>
          </thead>
          <tbody>
            {run.metrics.folds.length === 0 && (
              <tr>
                <td colSpan={7}>No out-of-sample fold started.</td>
              </tr>
            )}
            {run.metrics.folds.map((fold) => (
              <tr key={fold.fold}>
                <td>
                  {fold.fold}
                  {!fold.sufficient && <small>{fold.warning}</small>}
                </td>
                <td>{fold.train_labels}</td>
                <td>{fold.test_labels}</td>
                <td>{fold.ties}</td>
                <td>{formatPercent(fold.accuracy)}</td>
                <td>{fold.frequency_brier == null ? 'N/A' : fold.frequency_brier.toFixed(3)}</td>
                <td>{formatShare(fold.frequency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>Forward predictions · 尚未到期的预测</h2>
      <PointTable points={forward} />
      <details>
        <summary>Targets left unspecified · 规格未定义的目标</summary>
        <ul>
          {run.metrics.omitted_targets.map((item) => (
            <li key={item.name}>
              {item.name}. {item.reason}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

function PointTable({ points }: { points: PredictionPoint[] }) {
  if (points.length === 0) {
    return (
      <p className="screener-empty">
        No forward prediction was stored. The horizon bars already sit inside the folds.
      </p>
    );
  }
  return (
    <div className="screener-table">
      <table>
        <thead>
          <tr>
            <th>As of</th>
            <th>Class</th>
            <th>Historical frequency</th>
            <th>Probability</th>
            <th>Outcome</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.id}>
              <td>{formatTime(point.as_of)}</td>
              <td>{point.predicted_class ?? 'Tie'}</td>
              <td>{formatShare(point.historical_frequency)}</td>
              <td>{probabilityText(point)}</td>
              <td>
                {point.evaluation_status}
                {point.actual_class ? ` · ${point.actual_class}` : ''}
                {point.correct == null ? '' : point.correct ? ' · match' : ' · different'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RunTable({
  runs,
  onEvaluate,
  onOpenChart,
}: {
  runs: RunSummary[];
  onEvaluate: (id: number) => void;
  onOpenChart: (symbol: string, exchange: string | null, timeframe: string) => void;
}) {
  return (
    <div className="screener-table">
      <table>
        <thead>
          <tr>
            <th>Run</th>
            <th>Target</th>
            <th>Horizon</th>
            <th>Test labels</th>
            <th>Pending</th>
            <th>Saved</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {runs.map((run) => {
            const chartSymbol = run.symbol
              ? tradingViewSymbol(run.symbol, run.exchange ?? undefined)
              : null;
            return (
              <tr key={run.id}>
                <td>
                  {run.symbol ?? `Instrument ${run.id}`}
                  <small>
                    {run.model_version} · {run.provider_id}
                  </small>
                </td>
                <td>{run.target}</td>
                <td>{run.horizon_bars}</td>
                <td>{run.test_labels}</td>
                <td>{run.pending}</td>
                <td>{formatTime(run.created_at)}</td>
                <td>
                  <button
                    type="button"
                    className="button button-ghost"
                    onClick={() => onEvaluate(run.id)}
                  >
                    Update outcomes
                  </button>
                  {run.symbol && chartSymbol && (
                    <button
                      type="button"
                      className="button button-ghost"
                      onClick={() => onOpenChart(run.symbol ?? '', run.exchange, run.timeframe)}
                    >
                      Open {chartSymbol} chart
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
