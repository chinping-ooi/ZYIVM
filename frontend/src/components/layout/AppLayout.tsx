import { Outlet, useSearchParams, useLocation } from 'react-router';
import { WorkspacePage } from '../../pages/WorkspacePage';
import { Modal } from '../common/Modal';
import { SystemPage } from '../../pages/SystemPage';
import { WorkspaceTools } from './WorkspaceTools';

export function AppLayout() {
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const settingsOpen = params.get('settings') === 'open';

  function setSettingsOpen(open: boolean) {
    const next = new URLSearchParams(params);
    if (open) next.set('settings', 'open');
    else next.delete('settings');
    setParams(next, { replace: true });
  }

  return (
    <div className="app-layout">
      <main className="app-main">
        <Outlet />
      </main>
      {pathname !== '/' && pathname !== '/analysis' && <WorkspacePage panelsOnly />}
      <WorkspaceTools onOpenSettings={() => setSettingsOpen(true)} />
      <Modal
        open={settingsOpen}
        title="Workspace settings"
        className="settings-dialog"
        onClose={() => setSettingsOpen(false)}
      >
        <SystemPage />
      </Modal>
    </div>
  );
}
