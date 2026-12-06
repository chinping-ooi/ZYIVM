import type { ReactNode } from 'react';
import { MoreHorizontal, Plus, X } from 'lucide-react';
import { ToolbarButton } from '../common/ToolbarButton';
import { MARKET_WIDGETS, TradingViewMarketWidget } from './TradingViewMarketWidget';
import { useWorkspace } from '../../stores/workspace';

/** The main sidebar opens beside the fixed icon rail. */
export function WorkspaceSidebar({
  children,
  information,
  dataWindow,
  menuId,
  onAdd,
}: {
  children: ReactNode;
  information: ReactNode;
  dataWindow: ReactNode;
  menuId: string;
  onAdd: () => void;
}) {
  const panel = useWorkspace((state) => state.sidebarPanel);
  const setPanel = useWorkspace((state) => state.setSidebarPanel);
  return (
    <aside className="workspace-sidebar-shell" aria-label="Research sidebar">
      {panel && (
        <>
          <button
            type="button"
            className="sidebar-dismiss-area"
            aria-label="Dismiss drawer"
            onClick={() => setPanel(null)}
          />
          <section className="main-sidebar sidebar-drawer" aria-label="4 Main Sidebar">
            {panel === 'watchlist' ? (
              <>
                <div className="sidebar-list">
                  <header className="main-sidebar-heading">
                    <h2>Watchlist</h2>
                    <div>
                      <ToolbarButton
                        icon={Plus}
                        label="Add to watchlist"
                        onClick={onAdd}
                        iconOnly
                      />
                      <button
                        type="button"
                        className="button button-ghost button-icon"
                        popoverTarget={menuId}
                        aria-label="Watchlist options"
                        title="Watchlist options"
                      >
                        <MoreHorizontal size={20} strokeWidth={1.4} />
                      </button>
                      <ToolbarButton
                        icon={X}
                        label="Close drawer"
                        onClick={() => setPanel(null)}
                        iconOnly
                      />
                    </div>
                  </header>
                  <div className="sidebar-list-rows">{children}</div>
                  <p
                    className="sidebar-source-note"
                    title="Prices come from saved research series. A dash means a stored value is unavailable."
                  >
                    Stored research prices
                  </p>
                </div>
              </>
            ) : (
              <>
                <header className="main-sidebar-heading">
                  <h2>
                    {panel === 'data'
                      ? 'Data Window'
                      : panel === 'info'
                        ? 'Symbol information'
                        : MARKET_WIDGETS[panel].title}
                  </h2>
                  <ToolbarButton
                    icon={X}
                    label="Close drawer"
                    onClick={() => setPanel(null)}
                    iconOnly
                  />
                </header>
                <div className="sidebar-information">
                  {panel === 'news' || panel === 'calendar' ? (
                    <TradingViewMarketWidget key={panel} kind={panel} />
                  ) : panel === 'data' ? (
                    dataWindow
                  ) : (
                    information
                  )}
                </div>
              </>
            )}
          </section>
        </>
      )}
    </aside>
  );
}
