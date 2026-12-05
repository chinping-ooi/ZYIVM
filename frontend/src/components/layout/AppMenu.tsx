import { useId, useRef, useState, type KeyboardEvent } from 'react';
import {
  ChartNoAxesCombined,
  Database,
  Settings2,
  BookMarked,
  Info,
  Expand,
  CircleHelp,
  Plus,
} from 'lucide-react';
import { useWorkspace, type WorkspaceDialog } from '../../stores/workspace';
import { toggleFullscreen } from '../../utils/fullscreen';
import { NavLink, useLocation } from 'react-router';

/** Native popover provides top-layer positioning, outside dismissal and Escape. */
export function AppMenu() {
  const id = useId();
  const { pathname } = useLocation();
  const { setDialog, setSidebarPanel } = useWorkspace();
  const [error, setError] = useState('');
  function open(dialog: WorkspaceDialog) {
    popup.current?.hidePopover();
    if (dialog === 'research-watchlist' || dialog === 'details') {
      setSidebarPanel(dialog === 'details' ? 'info' : 'watchlist');
      setDialog(null);
    } else setDialog(dialog);
  }
  async function fullscreen() {
    try {
      await toggleFullscreen();
      setError('');
      popup.current?.hidePopover();
    } catch {
      setError('Fullscreen is unavailable in this browser.');
    }
  }
  const popup = useRef<HTMLElement>(null);
  function navigate(event: KeyboardEvent<HTMLElement>) {
    const links = [...(popup.current?.querySelectorAll<HTMLElement>('a, button') ?? [])];
    const index = links.indexOf(document.activeElement as HTMLElement);
    let next: number;
    if (event.key === 'ArrowDown') next = (index + 1) % links.length;
    else if (event.key === 'ArrowUp')
      next = index < 0 ? links.length - 1 : (index - 1 + links.length) % links.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = links.length - 1;
    else return;
    event.preventDefault();
    links[next]?.focus();
  }
  return (
    <>
      <button
        className="app-menu-trigger"
        popoverTarget={id}
        aria-label="Application menu"
        title="Application menu"
      >
        Z
      </button>
      <nav
        id={id}
        ref={popup}
        popover="auto"
        className="app-menu-popup"
        aria-label="Application navigation"
        onKeyDown={navigate}
      >
        <strong>Zyrels Investment</strong>
        <NavLink to="/" end onClick={() => popup.current?.hidePopover()}>
          <ChartNoAxesCombined size={18} />
          Supercharts
        </NavLink>
        <NavLink to="/data" onClick={() => popup.current?.hidePopover()}>
          <Database size={18} />
          Data
        </NavLink>
        <NavLink to="/settings" onClick={() => popup.current?.hidePopover()}>
          <Settings2 size={18} />
          Settings
        </NavLink>
        {pathname === '/' && (
          <div className="app-menu-research">
            <button type="button" onClick={() => open('research-watchlist')}>
              <BookMarked size={18} />
              Research watchlist
            </button>
            <button type="button" onClick={() => open('add-watchlist')}>
              <Plus size={18} />
              Add to research watchlist
            </button>
            <button type="button" onClick={() => open('details')}>
              <Info size={18} />
              Research symbol information
            </button>
            <button type="button" onClick={fullscreen}>
              <Expand size={18} />
              Fullscreen
            </button>
            <button type="button" onClick={() => open('help')}>
              <CircleHelp size={18} />
              Chart help
            </button>
            {error && <p role="status">{error}</p>}
          </div>
        )}
      </nav>
    </>
  );
}
