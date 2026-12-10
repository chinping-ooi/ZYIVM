import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CandlestickChart, ChartLine, Search } from 'lucide-react';
import { Modal } from '../components/common/Modal';
import { useQuery } from '@tanstack/react-query';
import { ResearchDataSection } from '../components/chart/ResearchDataSection';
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
  const [symbolSearchOpen, setSymbolSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [chartStyle, setChartStyle] = useState<'candles' | 'line'>('candles');
  const [emaPeriods, setEmaPeriods] = useState(EMA_PERIODS);
  const [showCrosses, setShowCrosses] = useState(false);
  const [overlays, setOverlays] = useState({
    structure: true,
    swings: false,
    levels: true,
    trendlines: false,
    sweeps: false,
    falseBreakouts: false,
    patterns: true,
    candlePatterns: false,
    flips: true,
  });
  const [showEma, setShowEma] = useState(true);
  const [comparison, setComparison] = useState('');
  const chartSelection = useWorkspace((state) => state.chartSelection);
  const [params] = useSearchParams();
  const requestedSeries = params.get('series') || undefined;
  const [chosen, setChosen] = useState<string | undefined>(requestedSeries);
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

  const comparisons = TIMEFRAMES.slice(
    TIMEFRAMES.findIndex((period) => period === selected?.timeframe) + 1,
  ).filter((period) => byTimeframe.has(period));
  const comparisonTimeframe = comparisons.find((period) => period === comparison);
  const query = search.trim().toLowerCase();
  const symbolResults = series.filter((row) =>
    `${row.symbol} ${row.name} ${row.timeframe} ${row.provider_id} ${row.exchange} ${tradingViewSymbol(row.symbol, row.exchange) ?? ''}`
      .toLowerCase()
      .includes(query),
  );
  const overlayOptions = [
    ['structure', 'Market structure · BOS / CHoCH'],
    ['levels', 'Current support and resistance'],
    ['swings', 'Swing labels · HH / HL / LH / LL'],
    ['trendlines', 'Historical trendlines'],
    ['sweeps', 'Liquidity sweeps'],
    ['falseBreakouts', 'False breakouts'],
    ['patterns', 'Chart patterns'],
    ['candlePatterns', 'Candlestick patterns'],
    ['flips', 'Confirmed EMA Flip'],
  ] as const;

  function setPrimaryEma(period: number, checked: boolean) {
    setEmaPeriods((current) =>
      checked ? [...current, period] : current.filter((value) => value !== period),
    );
  }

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
          onClick={() => {
            setSearch('');
            setSymbolSearchOpen(true);
          }}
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
      </header>
      <Modal
        open={symbolSearchOpen}
        title="Research symbol search"
        className="analysis-picker-dialog"
        onClose={() => setSymbolSearchOpen(false)}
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
                setSymbolSearchOpen(false);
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
      {catalog.isPending && <p role="status">Loading stored research series…</p>}
      {catalog.error && <p role="alert">{catalog.error.message}</p>}
      {catalog.data?.length === 0 && (
        <p>No stored research series. Sync history in Settings first.</p>
      )}
      {requestedSeries &&
        chosen === requestedSeries &&
        catalog.data &&
        !catalog.data.some((row) => seriesKey(row) === requestedSeries) && (
          <p role="status">That stored series is not in the database.</p>
        )}
      {selected && (
        <ResearchDataWindow
          key={seriesKey(selected)}
          storedSeries={selected}
          emaPeriods={showEma ? emaPeriods : []}
          showCrosses={showCrosses}
          overlays={overlays}
          indicatorControls={
            <ResearchDataSection title="Indicators">
              <div className="analysis-indicator-options">
                <div className="research-ema-option">
                  <input
                    type="checkbox"
                    aria-label="Show EMA lines"
                    checked={showEma}
                    onChange={(event) => setShowEma(event.target.checked)}
                  />
                  <details>
                    <summary>EMA</summary>
                    {EMA_PERIODS.map((period) => (
                      <label className="analysis-indicator-option" key={period}>
                        <input
                          type="checkbox"
                          aria-label={`EMA ${period}`}
                          checked={emaPeriods.includes(period)}
                          onChange={(event) => setPrimaryEma(period, event.target.checked)}
                        />
                        <span>{period}</span>
                      </label>
                    ))}
                  </details>
                </div>
                <label className="analysis-indicator-option">
                  <input
                    type="checkbox"
                    checked={showCrosses}
                    onChange={(event) => setShowCrosses(event.target.checked)}
                  />
                  <span>Crossover arrows</span>
                </label>
                {overlayOptions.map(([key, label]) => (
                  <label key={key} className="analysis-indicator-option">
                    <input
                      type="checkbox"
                      checked={overlays[key]}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setOverlays((current) => ({ ...current, [key]: checked }));
                      }}
                    />
                    <span>{label}</span>
                  </label>
                ))}
                {comparisons.length > 0 && (
                  <select
                    aria-label="Compare EMA alignment timeframe"
                    value={comparisonTimeframe ?? ''}
                    onChange={(event) => setComparison(event.target.value)}
                  >
                    <option value="">Higher timeframe</option>
                    {comparisons.map((period) => (
                      <option key={period} value={period}>
                        {period}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </ResearchDataSection>
          }
          comparisonTimeframe={comparisonTimeframe}
          chartStyle={chartStyle}
        />
      )}
    </div>
  );
}
