import { Outlet } from 'react-router';
import { AppMenu } from './AppMenu';

export function AppLayout() {
  return (
    <div className="app-layout">
      <AppMenu />
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
