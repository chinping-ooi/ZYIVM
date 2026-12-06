import { useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal } from '../components/common/Modal';
import { WatchlistRows } from '../components/chart/WatchlistRows';
import { ResearchDataWindow } from '../components/chart/ResearchDataWindow';
import { SymbolDetails } from '../components/chart/SymbolDetails';
import { WorkspaceSidebar } from '../components/chart/WorkspaceSidebar';
import { TradingViewChart } from '../components/chart/TradingViewChart';
import { tradingViewSymbol, widgetInterval } from '../components/chart/tradingView';
import { fetchStoredSeries, seriesKey, type StoredSeries } from '../services/market';
import {
  readWatchlist,
  readWatchlistSymbols,
  addWatchlist,
  removeWatchlist,
  selection,
  type WatchItem,
} from '../services/monitor';
import { AnalysisPage } from './AnalysisPage';
import { useWorkspace } from '../stores/workspace';

/** Only regions 4/5 are customized. Regions 1/2/3 remain the native chart. */
export function WorkspacePage({ analysis = false }: { analysis?: boolean }) {
  const {
    chartSelection,
    chartDefaults,
    setChartSelection,
    dialog: modal,
    setDialog: setModal,
    setSidebarPanel,
  } = useWorkspace();
  const [selectionError, setSelectionError] = useState('');
  const [selectedId, setSelectedId] = useState<number>();
  const [analysisSeries, setAnalysisSeries] = useState<StoredSeries>();
  const menuId = useId();
  const queryClient = useQueryClient();
  const watchlist = useQuery({
    queryKey: ['monitor', 'watchlist'],
    queryFn: readWatchlist,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const roster = useQuery({
    queryKey: ['monitor', 'watchlist-symbols'],
    queryFn: readWatchlistSymbols,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const catalog = useQuery({
    queryKey: ['market', 'series'],
    queryFn: fetchStoredSeries,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const watchAdd = useMutation({
    mutationFn: addWatchlist,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['monitor', 'watchlist'] }),
  });
  const watchRemove = useMutation({
    mutationFn: removeWatchlist,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['monitor', 'watchlist'] }),
  });
  function chartSymbolFor(item: WatchItem) {
    const metadata = catalog.data?.find((row) => row.instrument_id === item.instrument_id);
    return tradingViewSymbol(item.symbol, metadata?.exchange);
  }
  function openWatchItem(item: WatchItem) {
    setSelectedId(item.id);
    setSidebarPanel(null);
    const symbol = chartSymbolFor(item);
    if (!symbol) {
      setSelectionError(
        `No confirmed TradingView mapping for ${item.symbol}. Use the native chart symbol search.`,
      );
      return;
    }
    setSelectionError('');
    setChartSelection({ symbol, interval: widgetInterval(item.timeframe) });
  }
  const mappedWatchSymbols = (watchlist.data ?? [])
    .map(chartSymbolFor)
    .filter((symbol) => symbol !== null);
  const nativeWatchlist = [...new Set([...(roster.data ?? []), ...mappedWatchSymbols])];
  const selectedWatchItem = watchlist.data?.find((item) => item.id === selectedId);
  const infoSymbol =
    analysis && analysisSeries
      ? tradingViewSymbol(analysisSeries.symbol, analysisSeries.exchange)
      : chartSelection.symbol;
  const infoInterval =
    analysis && analysisSeries ? widgetInterval(analysisSeries.timeframe) : chartSelection.interval;
  const currentId =
    (analysis && analysisSeries
      ? watchlist.data?.find((item) => seriesKey(item) === seriesKey(analysisSeries))?.id
      : selectedId) ??
    watchlist.data?.find(
      (item) =>
        chartSymbolFor(item) === chartSelection.symbol &&
        widgetInterval(item.timeframe) === chartSelection.interval,
    )?.id;
  return (
    <div className="workspace workspace-native workspace-custom-sidebar">
      <div
        className={analysis ? 'workspace-chart-region analysis-region' : 'workspace-chart-region'}
      >
        {analysis ? (
          <AnalysisPage
            key={
              selectedWatchItem
                ? seriesKey(selectedWatchItem)
                : chartSelection.symbol + '|' + chartSelection.interval
            }
            watchItem={selectedWatchItem}
            onSeriesChange={setAnalysisSeries}
          />
        ) : (
          <TradingViewChart
            key={chartSelection.symbol + '|' + chartSelection.interval}
            symbol={chartSelection.symbol}
            interval={chartSelection.interval}
            watchlist={nativeWatchlist}
            preferences={chartDefaults}
          />
        )}
      </div>
      <WorkspaceSidebar
        menuId={menuId}
        onAdd={() => {
          setSidebarPanel(null);
          setModal('add-watchlist');
        }}
        dataWindow={
          <ResearchDataWindow
            key={
              selectedWatchItem
                ? seriesKey(selectedWatchItem)
                : chartSelection.symbol + '|' + chartSelection.interval
            }
            symbol={chartSelection.symbol}
            interval={chartSelection.interval}
            watchItem={selectedWatchItem}
          />
        }
        information={
          infoSymbol ? (
            <SymbolDetails key={infoSymbol} symbol={infoSymbol} interval={infoInterval} />
          ) : (
            <p>No confirmed TradingView information mapping for this research series.</p>
          )
        }
      >
        {(roster.isPending || watchlist.isPending) && (
          <p className="card-note" role="status">
            Loading watchlist…
          </p>
        )}
        {(roster.error || watchlist.error || watchRemove.error) && (
          <p className="card-note" role="alert">
            {roster.error?.message || watchlist.error?.message || watchRemove.error?.message} Chart
            loads independently.
          </p>
        )}
        {selectionError && (
          <p className="card-note" role="alert">
            {selectionError}
          </p>
        )}
        <WatchlistRows
          controlsId={menuId}
          selectedId={currentId}
          items={watchlist.data ?? []}
          onSelect={openWatchItem}
          onRemove={(id) => watchRemove.mutate(id)}
          busy={watchRemove.isPending}
          chart={{
            selectedSymbol: chartSelection.symbol,
            symbols: nativeWatchlist,
            symbolFor: chartSymbolFor,
            onSelect: (symbol) => {
              setSelectedId(undefined);
              setSidebarPanel(null);
              setSelectionError('');
              setChartSelection({ symbol, interval: chartSelection.interval });
            },
          }}
        />
      </WorkspaceSidebar>
      <Modal
        open={modal === 'add-watchlist'}
        title="Add to watchlist"
        onClose={() => setModal(null)}
      >
        <p className="card-note">
          Choose a stored research series. Adding a mapped symbol to the TradingView watchlist
          reloads the chart and may reset unsaved drawings.
        </p>
        {catalog.isPending && <p role="status">Loading stored series…</p>}
        {catalog.error && <p role="alert">{catalog.error.message}</p>}
        {watchAdd.error && <p role="alert">{watchAdd.error.message}</p>}
        {catalog.data?.length === 0 && <p>No stored series yet. Sync history in Settings first.</p>}
        <div className="watchlist-add-options">
          {catalog.data?.map((item) => {
            const saved = watchlist.data?.some(
              (row) =>
                row.instrument_id === item.instrument_id &&
                row.provider_id === item.provider_id &&
                row.timeframe === item.timeframe &&
                row.price_basis === item.price_basis,
            );
            return (
              <button
                key={seriesKey(item)}
                disabled={saved || watchAdd.isPending}
                onClick={() =>
                  watchAdd.mutate(selection(item), {
                    onSuccess: () => {
                      setModal(null);
                      setSidebarPanel(null);
                    },
                  })
                }
              >
                <strong>{item.symbol}</strong>
                <span>
                  {item.provider_id} · {item.timeframe} · {item.price_basis.replaceAll('_', ' ')}
                  {saved ? ' · Added' : ''}
                </span>
              </button>
            );
          })}
        </div>
      </Modal>

      <Modal open={modal === 'help'} title="TradingView chart" onClose={() => setModal(null)}>
        <p>
          Use TradingView's native toolbar for Indicators, chart types, symbol search, intervals and
          Snapshot. Use the custom Main Sidebar for the research watchlist and official
          symbol-information widgets. Controls and available markets follow the hosted widget, which
          differs from TradingView's full website.
        </p>
        <p>
          Mapped research symbols sync to the TradingView watchlist. TradingView selections and
          edits stay inside the widget. Changes to the synced symbol list or chart selection reload
          the widget and may reset unsaved drawings and settings.
        </p>
        <p>
          Native dialogs are positioned by TradingView inside its full workspace. Application
          research dialogs are centered on the viewport. Timeframe and chart-type popups are
          anchored to their native buttons.
        </p>
        <p>
          Object Tree/Data Window, keyboard commands and saving are limited to what this embed
          offers. Full website parity is not claimed. Custom Python overlays and dependable
          drawing/layout persistence remain unavailable/deferred.
        </p>
        <a
          className="chart-refresh"
          href="https://www.tradingview.com/widget-docs/widgets/charts/advanced-chart/"
          target="_blank"
          rel="noopener noreferrer"
        >
          TradingView widget documentation
        </a>
      </Modal>
    </div>
  );
}
