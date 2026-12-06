import { useEffect, useState } from 'react';
import { CandlestickChart, ChartLine, Search, SlidersHorizontal } from 'lucide-react';
import { Modal } from '../components/common/Modal';
import { useQuery } from '@tanstack/react-query';
import { ResearchDataWindow } from '../components/chart/ResearchDataWindow';
import { tradingViewSymbol, widgetInterval } from '../components/chart/tradingView';
import { fetchStoredSeries, seriesKey, type StoredSeries } from '../services/market';
import { TIMEFRAMES } from '../constants/market';
import type { WatchItem } from '../services/monitor';
import { useWorkspace } from '../stores/workspace';

const EMA_PERIODS = [5, 10, 20, 50, 100, 200];

export function AnalysisPage({
  watchItem,
  onSeriesChange,
}: {
  watchItem?: WatchItem;
  onSeriesChange?: (series?: StoredSeries) => void;
}) {
  const [dialog, setDialog] = useState<'symbols' | 'indicators' | null>(null);
  const [search, setSearch] = useState('');
  const [chartStyle, setChartStyle] = useState<'candles' | 'line'>('candles');
  const [emaPeriods, setEmaPeriods] = useState(EMA_PERIODS);
  const [showCrosses, setShowCrosses] = useState(true);
  const chartSelection = useWorkspace((state) => state.chartSelection);
  const [chosen, setChosen] = useState<string>();
  const catalog = useQuery({
    queryKey: ['market', 'series'],
    queryFn: fetchStoredSeries,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const series = catalog.data ?? [];
  const matches = series.filter((row) =>
    watchItem
      ? seriesKey(row) === seriesKey(watchItem)
      : tradingViewSymbol(row.symbol, row.exchange) === chartSelection.symbol &&
        widgetInterval(row.timeframe) === chartSelection.interval,
  );
  const selected =
    chosen === undefined
      ? matches.length === 1
        ? matches[0]
        : !watchItem && series.length === 1
          ? series[0]
          : undefined
      : series.find((row) => seriesKey(row) === chosen);

  useEffect(() => {
    onSeriesChange?.(selected);
  }, [onSeriesChange, selected]);

  const byTimeframe = new Map(
    series
      .filter(
        (row) =>
          selected &&
          row.instrument_id === selected.instrument_id &&
          row.provider_id === selected.provider_id &&
          row.price_basis === selected.price_basis,
      )
      .map((row) => [row.timeframe, row]),
  );

  function openDialog(type: 'symbols' | 'indicators') {
    setSearch('');
    setDialog(type);
  }

  const query = search.trim().toLowerCase();
  const symbolResults = series.filter((row) =>
    `${row.symbol} ${row.name} ${row.timeframe} ${row.provider_id} ${row.exchange} ${tradingViewSymbol(row.symbol, row.exchange) ?? ''}`
      .toLowerCase()
      .includes(query),
  );
  const indicatorResults = EMA_PERIODS.filter((period) => `ema ${period}`.includes(query));
  const showCrossoverSetting = 'crossover arrows'.includes(query);

  return (
    <div className="analysis-page">
      <h1 className="sr-only">Analysis</h1>
      <header className="analysis-heading" aria-label="Analysis controls">
        <button
          type="button"
          className="button button-ghost analysis-symbol-trigger"
          aria-label="Search research series"
          aria-haspopup="dialog"
          disabled={!series.length}
          onClick={() => openDialog('symbols')}
        >
          <Search size={17} aria-hidden="true" />
          <span>{selected?.symbol ?? 'Choose a symbol'}</span>
        </button>
        {selected && (
          <div
            className="analysis-intervals analysis-tool-group"
            role="group"
            aria-label="Stored timeframes"
          >
            {TIMEFRAMES.map((timeframe) => {
              const target = byTimeframe.get(timeframe);
              return (
                <button
                  key={timeframe}
                  type="button"
                  className="button button-ghost"
                  aria-pressed={selected.timeframe === timeframe}
                  disabled={!target}
                  title={target ? undefined : 'No stored series for this timeframe and source'}
                  onClick={() => target && setChosen(seriesKey(target))}
                >
                  {timeframe === '1M' ? '1Mon' : timeframe}
                </button>
              );
            })}
          </div>
        )}
        <div className="analysis-tool-group" role="group" aria-label="Chart type">
          <button
            type="button"
            className="button button-ghost"
            title="Candlesticks"
            aria-label="Candlesticks"
            aria-pressed={chartStyle === 'candles'}
            disabled={!selected}
            onClick={() => setChartStyle('candles')}
          >
            <CandlestickChart size={17} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="button button-ghost"
            title="Close price line"
            aria-label="Close price line"
            aria-pressed={chartStyle === 'line'}
            disabled={!selected}
            onClick={() => setChartStyle('line')}
          >
            <ChartLine size={17} aria-hidden="true" />
          </button>
        </div>
        <div className="analysis-tool-group">
          <button
            type="button"
            className="button button-ghost analysis-indicators-trigger"
            aria-haspopup="dialog"
            onClick={() => openDialog('indicators')}
            disabled={!selected}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            Indicators
          </button>
        </div>
      </header>
      <Modal
        open={dialog === 'symbols'}
        title="Research symbol search"
        className="analysis-picker-dialog"
        onClose={() => setDialog(null)}
      >
        <label className="analysis-picker-search">
          <Search size={17} aria-hidden="true" />
          <input
            autoFocus
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search stored symbols or series"
            aria-label="Search stored symbols or series"
          />
        </label>
        <div className="analysis-picker-list">
          {symbolResults.map((row) => (
            <button
              type="button"
              className="analysis-picker-row"
              key={seriesKey(row)}
              aria-pressed={selected !== undefined && seriesKey(selected) === seriesKey(row)}
              onClick={() => {
                setChosen(seriesKey(row));
                setDialog(null);
              }}
            >
              <span>
                <strong>{row.symbol}</strong>
                <small>{row.name}</small>
              </span>
              <span>
                {row.timeframe} · {row.provider_id}
                <small>{row.price_basis.replaceAll('_', ' ')}</small>
              </span>
            </button>
          ))}
          {!symbolResults.length && <p>No stored series match.</p>}
        </div>
      </Modal>
      <Modal
        open={dialog === 'indicators'}
        title="Research indicators"
        className="analysis-picker-dialog"
        onClose={() => setDialog(null)}
      >
        <label className="analysis-picker-search">
          <Search size={17} aria-hidden="true" />
          <input
            autoFocus
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search indicators"
            aria-label="Search indicators"
          />
        </label>
        <div className="analysis-picker-list">
          {indicatorResults.map((period) => (
            <label key={period} className="analysis-picker-row">
              <span>EMA {period}</span>
              <input
                type="checkbox"
                checked={emaPeriods.includes(period)}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setEmaPeriods((current) =>
                    checked ? [...current, period] : current.filter((value) => value !== period),
                  );
                }}
              />
            </label>
          ))}
          {showCrossoverSetting && (
            <label className="analysis-picker-row">
              <span>Crossover arrows</span>
              <input
                type="checkbox"
                checked={showCrosses}
                onChange={(event) => setShowCrosses(event.target.checked)}
              />
            </label>
          )}
          {!indicatorResults.length && !showCrossoverSetting && <p>No indicators match.</p>}
        </div>
      </Modal>
      {catalog.isPending && <p role="status">Loading stored research series…</p>}
      {catalog.error && <p role="alert">{catalog.error.message}</p>}
      {catalog.data?.length === 0 && (
        <p>No stored research series. Sync history in Settings first.</p>
      )}
      {selected && (
        <ResearchDataWindow
          key={seriesKey(selected)}
          storedSeries={selected}
          emaPeriods={emaPeriods}
          showCrosses={showCrosses}
          chartStyle={chartStyle}
        />
      )}
    </div>
  );
}
