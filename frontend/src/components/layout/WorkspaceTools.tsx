import {
  Expand,
  BookMarked,
  Info,
  CircleHelp,
  TableProperties,
  Newspaper,
  CalendarDays,
  ChartNoAxesCombined,
  ChartLine,
  ScanSearch,
  Target,
  History,
  Landmark,
  Settings2,
  Plus,
} from 'lucide-react';
import { BacktestingGuide } from '../chart/BacktestingGuide';
import { ToolbarButton } from '../common/ToolbarButton';
import { useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import { useWorkspace, type WorkspacePanel } from '../../stores/workspace';
import { toggleFullscreen } from '../../utils/fullscreen';

export function WorkspaceTools({ onOpenSettings }: { onOpenSettings: () => void }) {
  const { pathname } = useLocation();
  const isAnalysis = pathname === '/analysis';
  const { sidebarPanel: activePanel, setSidebarPanel, setDialog } = useWorkspace();
  const [error, setError] = useState('');
  const [guideOpen, setGuideOpen] = useState(false);

  function togglePanel(panel: WorkspacePanel) {
    setSidebarPanel(activePanel === panel ? null : panel);
  }

  async function fullscreen() {
    setSidebarPanel(null);
    try {
      await toggleFullscreen();
      setError('');
    } catch {
      setError('Fullscreen is unavailable in this browser.');
    }
  }

  return (
    <aside className="workspace-tools" aria-label="5 Icon Sidebar">
      <div className="workspace-tools-header" role="group" aria-label="Workspace display">
        <ToolbarButton icon={Expand} label="Fullscreen" onClick={fullscreen} iconOnly />
      </div>
      <nav aria-label="Application navigation">
        <NavLink
          to="/"
          end
          aria-label="Supercharts"
          title="Supercharts"
          onClick={() => setSidebarPanel(null)}
          className="button button-ghost button-icon"
        >
          <ChartNoAxesCombined aria-hidden="true" />
        </NavLink>
        <NavLink
          to="/analysis"
          aria-label="Analysis"
          title="Analysis"
          onClick={() => setSidebarPanel(null)}
          className="button button-ghost button-icon"
        >
          <ChartLine aria-hidden="true" />
        </NavLink>
        <NavLink
          to="/screener"
          aria-label="Screener"
          title="Screener"
          onClick={() => setSidebarPanel(null)}
          className="button button-ghost button-icon"
        >
          <ScanSearch aria-hidden="true" />
        </NavLink>
        <NavLink
          to="/prediction"
          aria-label="Prediction"
          title="Prediction"
          onClick={() => setSidebarPanel(null)}
          className="button button-ghost button-icon"
        >
          <Target aria-hidden="true" />
        </NavLink>
        <NavLink
          to="/backtesting"
          aria-label="Backtesting"
          title="Backtesting"
          onClick={() => setSidebarPanel(null)}
          className="button button-ghost button-icon"
        >
          <History aria-hidden="true" />
        </NavLink>
        <NavLink
          to="/research"
          aria-label="Fundamentals and Macro · 基本面与宏观"
          title="Fundamentals and Macro · 基本面与宏观"
          className="button button-ghost button-icon"
          onClick={() => setSidebarPanel(null)}
        >
          <Landmark aria-hidden="true" />
        </NavLink>
        <ToolbarButton
          icon={Settings2}
          label="Settings"
          onClick={() => {
            setSidebarPanel(null);
            onOpenSettings();
          }}
          iconOnly
        />
        <ToolbarButton
          icon={CircleHelp}
          label="Backtesting guide · 回测使用说明"
          onClick={() => setGuideOpen(true)}
          iconOnly
        />
      </nav>
      <div role="group" aria-label="Research panels">
        <ToolbarButton
          icon={BookMarked}
          label="Research watchlist"
          active={activePanel === 'watchlist'}
          onClick={() => togglePanel('watchlist')}
          iconOnly
        />
        <ToolbarButton
          icon={Plus}
          label="Add to research watchlist"
          onClick={() => {
            setSidebarPanel(null);
            setDialog('add-watchlist');
          }}
          iconOnly
        />
        <ToolbarButton
          icon={Info}
          label="Research symbol information"
          active={activePanel === 'info'}
          onClick={() => togglePanel('info')}
          iconOnly
        />
        <ToolbarButton
          icon={TableProperties}
          label="Research Data Window"
          active={activePanel === 'data'}
          onClick={() => {
            const analysisData = isAnalysis
              ? document.getElementById('analysis-data-window')
              : null;
            if (analysisData) {
              setSidebarPanel(null);
              analysisData.focus();
            } else {
              togglePanel('data');
            }
          }}
          iconOnly
        />
        <ToolbarButton
          icon={Newspaper}
          label="News Feed"
          active={activePanel === 'news'}
          onClick={() => togglePanel('news')}
          iconOnly
        />
        <ToolbarButton
          icon={CalendarDays}
          label="Economic Calendar"
          active={activePanel === 'calendar'}
          onClick={() => togglePanel('calendar')}
          iconOnly
        />
      </div>
      <BacktestingGuide open={guideOpen} onClose={() => setGuideOpen(false)} />
      {error && (
        <p className="workspace-action-error" role="status">
          {error}
        </p>
      )}
    </aside>
  );
}
