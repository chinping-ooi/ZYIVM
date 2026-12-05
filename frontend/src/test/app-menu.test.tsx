import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, it, vi } from 'vitest';
import { useWorkspace } from '../stores/workspace';
import { AppLayout } from '../components/layout/AppLayout';

it('replaces the header/footer with three working navigation links', () => {
  const hide = vi.fn();
  Object.defineProperty(HTMLElement.prototype, 'hidePopover', { configurable: true, value: hide });
  render(
    <MemoryRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<p>Chart workspace</p>} />
          <Route path="data" element={<p>Data page</p>} />
          <Route path="settings" element={<p>Settings page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  expect(screen.queryByRole('banner')).not.toBeInTheDocument();
  expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Application menu' })).toBeInTheDocument();
  expect(screen.getAllByRole('link')).toHaveLength(3);
  fireEvent.click(screen.getByRole('link', { name: 'Data' }));
  expect(screen.getByText('Data page')).toBeInTheDocument();
  expect(hide).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('link', { name: 'Settings' }));
  expect(screen.getByText('Settings page')).toBeInTheDocument();
});

it('moves keyboard focus within the popup navigation', () => {
  render(
    <MemoryRouter>
      <AppLayout />
    </MemoryRouter>,
  );
  const navigation = screen.getByRole('navigation', { name: 'Application navigation' });
  fireEvent.keyDown(navigation, { key: 'ArrowUp' });
  expect(within(navigation).getByRole('button', { name: 'Chart help' })).toHaveFocus();
  fireEvent.keyDown(navigation, { key: 'Home' });
  expect(screen.getByRole('link', { name: 'Supercharts' })).toHaveFocus();
  fireEvent.keyDown(navigation, { key: 'ArrowDown' });
  expect(screen.getByRole('link', { name: 'Data' })).toHaveFocus();
});

it('opens research tools through Z navigation without a second workspace rail', () => {
  useWorkspace.setState(useWorkspace.getInitialState());
  render(
    <MemoryRouter>
      <AppLayout />
    </MemoryRouter>,
  );
  const actions = within(screen.getByRole('navigation', { name: 'Application navigation' }));
  fireEvent.click(actions.getByRole('button', { name: 'Research watchlist' }));
  expect(useWorkspace.getState().sidebarPanel).toBe('watchlist');
  fireEvent.click(
    within(screen.getByRole('navigation', { name: 'Application navigation' })).getByRole('button', {
      name: 'Add to research watchlist',
    }),
  );
  expect(useWorkspace.getState().dialog).toBe('add-watchlist');
  fireEvent.click(actions.getByRole('button', { name: 'Research symbol information' }));
  expect(useWorkspace.getState().sidebarPanel).toBe('info');
  expect(screen.queryByRole('complementary', { name: '5 Icon Sidebar' })).not.toBeInTheDocument();
  useWorkspace.setState(useWorkspace.getInitialState());
});
