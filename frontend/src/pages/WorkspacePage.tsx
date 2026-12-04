import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  Panel,
  PanelGroup,
  PanelResizeHandle,
  type ImperativePanelHandle,
} from 'react-resizable-panels';
import {
  Bell,
  CandlestickChart,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Crosshair,
  Database,
  Expand,
  Focus,
  GripVertical,
  List,
  LoaderCircle,
  Maximize2,
  Minus,
  MousePointer2,
  PanelRightClose,
  Plus,
  Redo2,
  Ruler,
  Search,
  Settings2,
  SlidersHorizontal,
  TrendingUp,
  Trash2,
  Undo2,
  Unplug,
  X,
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/common/EmptyState';
import { ToolbarButton } from '../components/common/ToolbarButton';
import { DATE_RANGES, TIMEFRAMES, TIMEZONES, type Timeframe } from '../constants/market';
import { useWorkspace } from '../stores/workspace';
import { useSystemStatus } from '../hooks/useSystemStatus';
import { StatusBadge } from '../components/common/StatusBadge';

const DRAWING_TOOLS = [
  { icon: MousePointer2, label: 'Select drawing' },
  { icon: Crosshair, label: 'Crosshair' },
  { icon: TrendingUp, label: 'Trend line' },
  { icon: Minus, label: 'Horizontal line' },
  { icon: Ruler, label: 'Measurement' },
  { icon: Trash2, label: 'Remove drawings' },
];

export function WorkspacePage() {
  const { instrument, timeframe, timezone, setTimeframe, setTimezone } = useWorkspace();
  const { data, isPending, isError } = useSystemStatus();
  const workspace = useRef<HTMLDivElement>(null);
  const watchlistPanel = useRef<ImperativePanelHandle>(null);
  const researchPanel = useRef<ImperativePanelHandle>(null);
  const [watchlistCollapsed, setWatchlistCollapsed] = useState(false);
  const [researchCollapsed, setResearchCollapsed] = useState(true);
  const [fullscreenError, setFullscreenError] = useState('');
  useEffect(() => {
    const narrowScreen = window.matchMedia('(max-width: 620px)');
    function keepChartVisible() {
      if (narrowScreen.matches) watchlistPanel.current?.collapse();
    }
    keepChartVisible();
    narrowScreen.addEventListener('change', keepChartVisible);
    return () => narrowScreen.removeEventListener('change', keepChartVisible);
  }, []);
  const provider = data?.components.find((component) => component.id === 'yfinance');
  const needsConfiguration = data?.components.some(
    (component) => component.state === 'configuration_required',
  );

  function toggleWatchlist() {
    if (watchlistCollapsed) watchlistPanel.current?.expand();
    else watchlistPanel.current?.collapse();
  }

  function toggleResearch() {
    if (researchCollapsed) researchPanel.current?.expand();
    else researchPanel.current?.collapse();
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await workspace.current?.requestFullscreen();
      setFullscreenError('');
    } catch {
      setFullscreenError('Fullscreen is unavailable in this browser.');
    }
  }

  return (
    <div className="workspace" ref={workspace}>
      <div className="chart-toolbar" role="toolbar" aria-label="Chart toolbar">
        <Button
          variant="ghost"
          size="sm"
          className="symbol-search"
          disabled
          title="Symbol search · Planned for Phase 03"
        >
          <Search size={17} />
          <strong>{instrument.symbol}</strong>
          <ChevronDown size={13} />
        </Button>
        <span className="toolbar-divider" />
        <div className="timeframe-buttons" role="group" aria-label="Chart timeframe">
          {(['5m', '15m', '1H', '4H', '1D', '1W'] as const).map((value) => (
            <button
              key={value}
              aria-pressed={timeframe === value}
              className={timeframe === value ? 'selected' : ''}
              onClick={() => setTimeframe(value)}
            >
              {value}
            </button>
          ))}
        </div>
        <select
          aria-label="All timeframes"
          className="toolbar-select all-timeframes"
          value={timeframe}
          onChange={(event) => setTimeframe(event.target.value as Timeframe)}
        >
          {TIMEFRAMES.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
        <span className="toolbar-divider" />
        <ToolbarButton icon={CandlestickChart} label="Chart type" disabled iconOnly />
        <ToolbarButton icon={SlidersHorizontal} label="Indicators" disabled />
        <span className="toolbar-divider optional-tool" />
        <ToolbarButton icon={Focus} label="Replay" disabled />
        <div className="toolbar-spacer" />
        <div className="history-tools">
          <ToolbarButton icon={Undo2} label="Undo" disabled iconOnly />
          <ToolbarButton icon={Redo2} label="Redo" disabled iconOnly />
        </div>
        <ToolbarButton
          icon={Expand}
          label="Toggle fullscreen"
          onClick={() => void toggleFullscreen()}
          iconOnly
        />
      </div>
      <div className={`workspace-notice ${isError ? 'notice-error' : ''}`} role="status">
        {isPending ? <LoaderCircle size={15} className="spin" /> : <Unplug size={15} />}
        <span>
          {isPending
            ? 'Reading local configuration…'
            : isError
              ? 'Backend unavailable. Start FastAPI to read configuration.'
              : needsConfiguration
                ? 'Workspace ready. Configure Supabase to begin connecting market data.'
                : 'Configuration loaded. Market data integration starts in Phase 02.'}
        </span>
        <Link to="/data">{isError ? 'Connection details' : 'View connections'}</Link>
      </div>
      {fullscreenError && (
        <div role="alert" className="fullscreen-error">
          {fullscreenError}
        </div>
      )}
      <div className="workspace-body">
        <aside className="drawing-rail" aria-label="Drawing tools">
          <div className="drawing-tools">
            {DRAWING_TOOLS.map((tool) => (
              <ToolbarButton key={tool.label} {...tool} disabled iconOnly />
            ))}
          </div>
          <div className="rail-bottom">
            <ToolbarButton icon={CircleHelp} label="Drawing help" disabled iconOnly />
          </div>
        </aside>
        <div className="resizable-area">
          <PanelGroup direction="vertical" autoSaveId="zyrels-research-height-v1">
            <Panel minSize={45}>
              <PanelGroup direction="horizontal" autoSaveId="zyrels-watchlist-width-v1">
                <Panel minSize={45}>
                  <section
                    className="chart-section"
                    aria-label={`${instrument.symbol} ${timeframe} chart workspace`}
                  >
                    <div className="chart-heading">
                      <div>
                        <div className="instrument-title">
                          <strong>{instrument.name}</strong>
                          <span>·</span>
                          <span>{timeframe}</span>
                          <span>·</span>
                          <span>{instrument.exchange}</span>
                          <span className="small-tag">{instrument.currency}</span>
                        </div>
                        <div className="ohlc-placeholder">
                          <span>O —</span>
                          <span>H —</span>
                          <span>L —</span>
                          <span>C —</span>
                          <span className="muted">Volume —</span>
                        </div>
                      </div>
                      <span className="chart-state">No market data</span>
                    </div>
                    <div className="chart-canvas">
                      <div className="price-axis" aria-hidden="true">
                        <span>—</span>
                        <span>—</span>
                        <span>—</span>
                        <span>—</span>
                        <span>—</span>
                      </div>
                      <EmptyState
                        icon={ChartNoAxesCombined}
                        title="Your research starts here"
                        action={
                          <Button asChild variant="outline">
                            <Link to="/data">
                              <Database size={16} />
                              View data connections
                            </Link>
                          </Button>
                        }
                      >
                        The chart workspace is ready. Real candles and indicators will appear after
                        the Phase 02–03 data integration.
                      </EmptyState>
                      <div className="chart-watermark" aria-hidden="true">
                        ZYRELS
                      </div>
                      <span className="canvas-note">UI foundation · No simulated prices</span>
                    </div>
                    <div className="chart-range-bar">
                      <div className="range-buttons">
                        {DATE_RANGES.map((range) => (
                          <button
                            key={range}
                            disabled
                            title="Date range · Available when history is connected"
                          >
                            {range}
                          </button>
                        ))}
                      </div>
                      <div className="range-options">
                        <label className="timezone-select">
                          <span className="sr-only">Chart display timezone</span>
                          <select
                            value={timezone}
                            onChange={(event) => setTimezone(event.target.value)}
                          >
                            {TIMEZONES.map((zone) => (
                              <option key={zone}>{zone}</option>
                            ))}
                          </select>
                        </label>
                        <button disabled title="Price scale · Planned">
                          log
                        </button>
                        <button disabled title="Price scale · Planned">
                          auto
                        </button>
                      </div>
                    </div>
                  </section>
                </Panel>
                <PanelResizeHandle
                  className="resize-handle resize-horizontal"
                  aria-label="Resize watchlist"
                >
                  <GripVertical size={11} />
                </PanelResizeHandle>
                <Panel
                  ref={watchlistPanel}
                  defaultSize={25}
                  minSize={20}
                  maxSize={40}
                  collapsible
                  collapsedSize={0}
                  onCollapse={() => setWatchlistCollapsed(true)}
                  onExpand={() => setWatchlistCollapsed(false)}
                >
                  <aside
                    className="watchlist-panel"
                    aria-label="Watchlist and symbol details"
                    aria-hidden={watchlistCollapsed}
                    inert={watchlistCollapsed}
                  >
                    <div className="watchlist-heading">
                      <h2>Watchlist</h2>
                      <div>
                        <ToolbarButton icon={Plus} label="Add symbol" disabled iconOnly />
                        <ToolbarButton
                          icon={PanelRightClose}
                          label="Collapse watchlist"
                          onClick={toggleWatchlist}
                          iconOnly
                        />
                      </div>
                    </div>
                    <div className="watchlist-columns">
                      <span>Symbol</span>
                      <span>Last</span>
                      <span>Chg%</span>
                    </div>
                    <div className="watchlist-empty">
                      <List size={24} strokeWidth={1.3} />
                      <strong>No saved symbols yet</strong>
                      <p>Watchlists require the database and market integration.</p>
                      <span className="small-tag">Phase 03</span>
                    </div>
                    <section className="symbol-details">
                      <div className="detail-title">
                        <span className="instrument-monogram">A</span>
                        <div>
                          <h2>{instrument.symbol}</h2>
                          <p>{instrument.name}</p>
                        </div>
                      </div>
                      <div className="symbol-price">
                        — <span>{instrument.currency}</span>
                      </div>
                      <p className="no-quote">No quote available</p>
                      <dl>
                        <div>
                          <dt>Data provider</dt>
                          <dd>Yahoo Finance</dd>
                        </div>
                        <div>
                          <dt>Provider status</dt>
                          <dd>{provider ? <StatusBadge state={provider.state} /> : 'Unknown'}</dd>
                        </div>
                        <div>
                          <dt>Price basis</dt>
                          <dd>Unavailable</dd>
                        </div>
                        <div>
                          <dt>Market status</dt>
                          <dd>Unavailable</dd>
                        </div>
                        <div>
                          <dt>Last update</dt>
                          <dd>—</dd>
                        </div>
                        <div>
                          <dt>Timeframe</dt>
                          <dd>{timeframe}</dd>
                        </div>
                      </dl>
                      <p className="card-note">
                        Default instrument selection only. Source, price basis and session status
                        require verified data.
                      </p>
                    </section>
                  </aside>
                </Panel>
              </PanelGroup>
            </Panel>
            <PanelResizeHandle
              className="resize-handle resize-vertical"
              aria-label="Resize research panel"
            />
            <Panel
              ref={researchPanel}
              defaultSize={0}
              minSize={18}
              maxSize={45}
              collapsible
              collapsedSize={0}
              onCollapse={() => setResearchCollapsed(true)}
              onExpand={() => setResearchCollapsed(false)}
            >
              <section
                className="research-content"
                aria-label="Analysis panel"
                aria-hidden={researchCollapsed}
                inert={researchCollapsed}
              >
                <EmptyState
                  compact
                  icon={CandlestickChart}
                  title={`${instrument.symbol} · ${timeframe} analysis`}
                >
                  Shared indicators and technical analysis require market data. Basic indicators
                  arrive in Phase 03; research algorithms follow their specifications in Phase 04.
                </EmptyState>
              </section>
            </Panel>
          </PanelGroup>
        </div>
        <aside className="right-rail" aria-label="Workspace panels">
          <ToolbarButton
            icon={List}
            label="Toggle watchlist"
            onClick={toggleWatchlist}
            active={!watchlistCollapsed}
            iconOnly
          />
          <ToolbarButton icon={Bell} label="Alerts" disabled iconOnly />
          <ToolbarButton icon={Database} label="Data tools" disabled iconOnly />
          <div className="toolbar-spacer" />
          <Button
            asChild
            variant="ghost"
            size="icon"
            aria-label="Workspace settings"
            title="Workspace settings"
          >
            <Link to="/settings">
              <Settings2 size={18} />
            </Link>
          </Button>
        </aside>
      </div>
      <div className="research-tabs">
        <button
          className={!researchCollapsed ? 'active' : ''}
          onClick={toggleResearch}
          aria-expanded={!researchCollapsed}
        >
          <CandlestickChart size={15} />
          Analysis
        </button>
        {['Prediction', 'Forecast', 'Strategy Tester', 'Events'].map((tab) => (
          <button key={tab} disabled title={`${tab} · Planned`}>
            {tab}
            <span className="planned-label">Planned</span>
          </button>
        ))}
        <div className="toolbar-spacer" />
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleResearch}
          aria-label={researchCollapsed ? 'Expand analysis panel' : 'Collapse analysis panel'}
        >
          {researchCollapsed ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
        </Button>
        <Button variant="ghost" size="icon" disabled aria-label="Maximize research panel · Planned">
          <Maximize2 size={15} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => researchPanel.current?.collapse()}
          disabled={researchCollapsed}
          aria-label="Close analysis panel"
        >
          <X size={16} />
        </Button>
      </div>
    </div>
  );
}
