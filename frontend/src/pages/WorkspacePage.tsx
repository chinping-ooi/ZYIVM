import { useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal } from '../components/common/Modal';
import { WatchlistRows } from '../components/chart/WatchlistRows';
import { ResearchDataWindow } from '../components/chart/ResearchDataWindow';
import { SymbolDetails } from '../components/chart/SymbolDetails';
import { WorkspaceSidebar } from '../components/chart/WorkspaceSidebar';
import { TradingViewChart } from '../components/chart/TradingViewChart';
import { tradingViewSymbol, widgetInterval } from '../components/chart/tradingView';
import { fetchStoredSeries, seriesKey } from '../services/market';
import {
  readWatchlist,
  addWatchlist,
  removeWatchlist,
  selection,
  type WatchItem,
} from '../services/monitor';
import { useWorkspace, type WorkspaceDialog } from '../stores/workspace';
import { toggleFullscreen } from '../utils/fullscreen';

/** Only regions 4/5 are customized. Regions 1/2/3 remain the native chart. */
export function WorkspacePage() {
  const {
    chartSelection,
    setChartSelection,
    dialog: modal,
    setDialog: setModal,
    sidebarPanel,
    setSidebarPanel,
  } = useWorkspace();
  const [selectionError, setSelectionError] = useState('');
  const [fullscreenError, setFullscreenError] = useState('');
  const [selectedId, setSelectedId] = useState<number>();
  const menuId = useId();
  const queryClient = useQueryClient();
  const watchlist = useQuery({
    queryKey: ['monitor', 'watchlist'],
    queryFn: readWatchlist,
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
  function openWatchItem(item: WatchItem) {
    const metadata = catalog.data?.find((row) => row.instrument_id === item.instrument_id);
    const symbol = tradingViewSymbol(item.symbol, metadata?.exchange);
    if (!symbol) {
      setSelectionError(
        `No confirmed TradingView mapping for ${item.symbol}. Use the native chart symbol search.`,
      );
      return;
    }
    setSelectedId(item.id);
    setSelectionError('');
    setChartSelection({ symbol, interval: widgetInterval(item.timeframe) });
  }
  function openPanel(dialog: WorkspaceDialog) {
    if (dialog === 'research-watchlist' || dialog === 'details' || dialog === 'data-window') {
      const next = dialog === 'details' ? 'info' : dialog === 'data-window' ? 'data' : 'watchlist';
      setSidebarPanel(sidebarPanel === next ? null : next);
    } else setModal(dialog);
  }
  async function fullscreen() {
    try {
      await toggleFullscreen();
      setFullscreenError('');
    } catch {
      setFullscreenError('Fullscreen is unavailable in this browser.');
    }
  }
  const currentId =
    selectedId ??
    watchlist.data?.find((item) => {
      const metadata = catalog.data?.find((row) => row.instrument_id === item.instrument_id);
      return (
        tradingViewSymbol(item.symbol, metadata?.exchange) === chartSelection.symbol &&
        widgetInterval(item.timeframe) === chartSelection.interval
      );
    })?.id;
  return (
    <div className="workspace workspace-native workspace-custom-sidebar">
      <div className="workspace-chart-region">
        <TradingViewChart
          key={chartSelection.symbol + '|' + chartSelection.interval}
          symbol={chartSelection.symbol}
          interval={chartSelection.interval}
        />
      </div>
      <WorkspaceSidebar
        menuId={menuId}
        onAdd={() => setModal('add-watchlist')}
        onOpen={openPanel}
        onFullscreen={fullscreen}
        error={fullscreenError}
        dataWindow={
          <ResearchDataWindow symbol={chartSelection.symbol} interval={chartSelection.interval} />
        }
        information={
          <SymbolDetails
            key={chartSelection.symbol}
            symbol={chartSelection.symbol}
            interval={chartSelection.interval}
          />
        }
      >
        {watchlist.isPending && (
          <p className="card-note" role="status">
            Loading watchlist…
          </p>
        )}
        {(watchlist.error || watchRemove.error) && (
          <p className="card-note" role="alert">
            {watchlist.error?.message || watchRemove.error?.message} Chart loads independently.
          </p>
        )}
        {selectionError && (
          <p className="card-note" role="alert">
            {selectionError}
          </p>
        )}
        {watchlist.data && (
          <WatchlistRows
            controlsId={menuId}
            selectedId={currentId}
            items={watchlist.data}
            onSelect={openWatchItem}
            onRemove={(id) => watchRemove.mutate(id)}
            busy={watchRemove.isPending}
          />
        )}
      </WorkspaceSidebar>
      <Modal
        open={modal === 'add-watchlist'}
        title="Add to watchlist"
        onClose={() => {
          setModal(null);
          setSidebarPanel('watchlist');
        }}
      >
        <p className="card-note">
          Choose a stored research series. The symbol, provider, timeframe and price basis are saved
          together.
        </p>
        {catalog.isPending && <p role="status">Loading stored series…</p>}
        {catalog.error && <p role="alert">{catalog.error.message}</p>}
        {watchAdd.error && <p role="alert">{watchAdd.error.message}</p>}
        {catalog.data?.length === 0 && (
          <p>No stored series yet. Sync history on the Data page first.</p>
        )}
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
                      setSidebarPanel('watchlist');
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
          Native chart selections update within TradingView. They do not notify the Zyrels research
          selection or save the list to PostgreSQL. Selecting a research watchlist item recreates
          the widget; unsaved drawings/settings may reset.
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
