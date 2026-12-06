import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, it, vi } from 'vitest';
import { useWorkspace } from '../stores/workspace';
import { AppLayout } from '../components/layout/AppLayout';

vi.mock('../pages/SystemPage', () => ({
  SystemPage: () => <p>Data connections</p>,
}));

it('opens Settings over the same mounted chart workspace', () => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.setAttribute('open', '');
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.removeAttribute('open');
    },
  });
  render(
    <MemoryRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<p>Chart workspace</p>} />
          <Route path="analysis" element={<h1>Analysis</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  const sidebar = screen.getByRole('complementary', { name: '5 Icon Sidebar' });
  expect(sidebar.firstElementChild).toContainElement(
    within(sidebar).getByRole('button', { name: 'Fullscreen' }),
  );
  expect(screen.queryByRole('button', { name: 'Application menu' })).not.toBeInTheDocument();
  expect(within(sidebar).getByRole('link', { name: 'Supercharts' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(within(sidebar).queryByRole('link', { name: 'Data' })).toBeNull();
  const chart = screen.getByText('Chart workspace');
  fireEvent.click(within(sidebar).getByRole('button', { name: 'Settings' }));
  const dialog = screen.getByRole('dialog', { name: 'Workspace settings' });
  expect(within(dialog).getByText('Data connections')).toBeInTheDocument();
  expect(screen.getByText('Chart workspace')).toBe(chart);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close Workspace settings' }));
  expect(screen.queryByRole('dialog', { name: 'Workspace settings' })).toBeNull();
  expect(screen.getByText('Chart workspace')).toBe(chart);
  fireEvent.click(within(sidebar).getByRole('link', { name: 'Analysis' }));
  expect(screen.getByRole('heading', { name: 'Analysis' })).toBeInTheDocument();
  expect(within(sidebar).getByRole('button', { name: 'Economic Calendar' })).toBeInTheDocument();
  expect(within(sidebar).getByRole('link', { name: 'Analysis' })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

it('opens research tools directly from the fixed sidebar', () => {
  useWorkspace.setState(useWorkspace.getInitialState());
  render(
    <MemoryRouter>
      <AppLayout />
    </MemoryRouter>,
  );
  const sidebar = screen.getByRole('complementary', { name: '5 Icon Sidebar' });
  fireEvent.click(within(sidebar).getByRole('button', { name: 'Research watchlist' }));
  expect(useWorkspace.getState().sidebarPanel).toBe('watchlist');
  fireEvent.click(within(sidebar).getByRole('button', { name: 'Add to research watchlist' }));
  expect(useWorkspace.getState().dialog).toBe('add-watchlist');
  fireEvent.click(within(sidebar).getByRole('button', { name: 'Research symbol information' }));
  expect(useWorkspace.getState().sidebarPanel).toBe('info');
  useWorkspace.setState(useWorkspace.getInitialState());
});
