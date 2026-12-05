import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MoreHorizontal, Plus } from 'lucide-react';
import { ToolbarButton } from '../common/ToolbarButton';
import { WorkspaceTools } from '../layout/WorkspaceTools';
import { useWorkspace, type WorkspaceDialog } from '../../stores/workspace';

const WIDTH_KEY = 'zyrels-main-sidebar-width-v1';
const clampWidth = (width: number) => Math.min(480, Math.max(260, width));

/** Regions 4 and 5 only: one main panel and one icon column. */
export function WorkspaceSidebar({
  children,
  information,
  dataWindow,
  menuId,
  onAdd,
  onOpen,
  onFullscreen,
  error,
}: {
  children: ReactNode;
  information: ReactNode;
  dataWindow: ReactNode;
  menuId: string;
  onAdd: () => void;
  onOpen: (dialog: WorkspaceDialog) => void;
  onFullscreen: () => void;
  error: string;
}) {
  const panel = useWorkspace((state) => state.sidebarPanel);
  const setPanel = useWorkspace((state) => state.setSidebarPanel);
  const [width, setWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(WIDTH_KEY));
      return saved > 0 ? clampWidth(saved) : 320;
    } catch {
      return 320;
    }
  });
  const drag = useRef<{ x: number; width: number } | null>(null);
  useEffect(() => {
    try {
      localStorage.setItem(WIDTH_KEY, String(width));
    } catch {
      /* Device preference is optional. */
    }
  }, [width]);
  useEffect(() => {
    const narrow = window.matchMedia('(max-width: 850px)');
    const collapse = () => {
      if (narrow.matches) setPanel(null);
    };
    collapse();
    narrow.addEventListener('change', collapse);
    return () => narrow.removeEventListener('change', collapse);
  }, [setPanel]);
  return (
    <aside className="workspace-sidebar-shell" aria-label="Regions 4 and 5">
      {panel && (
        <section className="main-sidebar" aria-label="4 Main Sidebar" style={{ width }}>
          <div
            className="sidebar-resizer"
            role="separator"
            aria-label="Resize Main Sidebar"
            aria-orientation="vertical"
            tabIndex={0}
            aria-valuemin={260}
            aria-valuemax={480}
            aria-valuenow={width}
            onPointerDown={(event) => {
              event.preventDefault();
              drag.current = { x: event.clientX, width };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              if (drag.current)
                setWidth(clampWidth(drag.current.width + drag.current.x - event.clientX));
            }}
            onPointerUp={(event) => {
              drag.current = null;
              event.currentTarget.releasePointerCapture(event.pointerId);
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onKeyDown={(event) => {
              if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
                event.preventDefault();
                setWidth(
                  event.key === 'Home'
                    ? 260
                    : event.key === 'End'
                      ? 480
                      : clampWidth(width + (event.key === 'ArrowLeft' ? 10 : -10)),
                );
              }
            }}
          />
          {panel === 'watchlist' ? (
            <>
              <div className="sidebar-list">
                <header className="main-sidebar-heading">
                  <h2>Watchlist</h2>
                  <div>
                    <ToolbarButton icon={Plus} label="Add to watchlist" onClick={onAdd} iconOnly />
                    <button
                      type="button"
                      className="button button-ghost button-icon"
                      popoverTarget={menuId}
                      aria-label="Watchlist options"
                      title="Watchlist options"
                    >
                      <MoreHorizontal size={20} strokeWidth={1.4} />
                    </button>
                  </div>
                </header>
                <div className="sidebar-list-rows">{children}</div>
                <p
                  className="sidebar-source-note"
                  title="Prices come from stored research candles, independently of TradingView chart quotes."
                >
                  Stored research prices
                </p>
              </div>
            </>
          ) : (
            <>
              <header className="main-sidebar-heading">
                <h2>{panel === 'data' ? 'Data Window' : 'Symbol information'}</h2>
              </header>
              <div className="sidebar-information">
                {panel === 'data' ? dataWindow : information}
              </div>
            </>
          )}
        </section>
      )}
      <WorkspaceTools
        onOpen={onOpen}
        onFullscreen={onFullscreen}
        error={error}
        activePanel={panel}
      />
    </aside>
  );
}
