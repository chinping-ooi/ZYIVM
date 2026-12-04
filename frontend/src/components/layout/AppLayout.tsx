import {
  Activity,
  ChartNoAxesCombined,
  Database,
  FlaskConical,
  Settings2,
  SlidersHorizontal,
} from 'lucide-react';
import { NavLink, Outlet } from 'react-router';
import { useSystemStatus } from '../../hooks/useSystemStatus';

export function AppLayout() {
  const { data, isPending, isError } = useSystemStatus();
  const backendLabel = isPending
    ? 'Connecting to local API'
    : isError
      ? 'Backend unavailable'
      : 'Local API ready';
  return (
    <div className="app-layout">
      <header className="app-header">
        <NavLink to="/" className="brand" aria-label="Zyrels Investment home">
          <span className="brand-mark">Z</span>
          <span>
            Zyrels<span className="brand-secondary"> Investment</span>
          </span>
        </NavLink>
        <nav className="main-nav" aria-label="Main navigation">
          <NavLink to="/" end>
            <ChartNoAxesCombined size={16} />
            Supercharts
          </NavLink>
          <button disabled title="Screener · Planned for Phase 07">
            <SlidersHorizontal size={16} />
            Screener<span className="planned-label">Planned</span>
          </button>
          <button disabled title="Strategy Lab · Planned for Phase 05">
            <FlaskConical size={16} />
            Strategy Lab<span className="planned-label">Planned</span>
          </button>
          <NavLink to="/data">
            <Database size={16} />
            Data
          </NavLink>
          <NavLink to="/settings">
            <Settings2 size={16} />
            Settings
          </NavLink>
        </nav>
        <div className="local-badge">
          <span />
          Local workspace
        </div>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
      <footer className="app-footer">
        <span className={isError ? 'footer-error' : ''}>
          <Activity size={13} />
          {backendLabel}
        </span>
        <span className="footer-note">
          {data?.phase ?? 'Phase 01 · Foundation'}
          <span className="footer-separator">/</span>Market data not connected
        </span>
        <span>
          Research workspace<span className="footer-separator">·</span>v{data?.version ?? '0.1.0'}
        </span>
      </footer>
    </div>
  );
}
