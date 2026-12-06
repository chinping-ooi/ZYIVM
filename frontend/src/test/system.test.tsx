import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readChartPreferences } from '../stores/chartPreferences';
import { SystemPage } from '../pages/SystemPage';
import { isSystemStatus } from '../types/system';

const statusFixture = {
  app_name: 'Zyrels Investment',
  version: '0.1.0',
  phase: 'Phase 01 · Foundation',
  checked_at: '2026-12-04T00:00:00Z',
  timezone: 'Asia/Kuala_Lumpur',
  components: [
    {
      id: 'database',
      name: 'Supabase Database',
      state: 'configuration_required',
      message: 'Set DATABASE_URL.',
    },
    {
      id: 'yfinance',
      name: 'Yahoo Finance',
      state: 'disabled',
      message: 'Disabled in backend configuration.',
    },
  ],
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SystemPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.removeItem('zyrels-chart-preferences-v1');
});

describe('system status boundary', () => {
  it('rejects unknown states and malformed responses', () => {
    expect(isSystemStatus(statusFixture)).toBe(true);
    expect(isSystemStatus({ ...statusFixture, components: [{ state: 'connected' }] })).toBe(false);
    expect(isSystemStatus(null)).toBe(false);
  });

  it('shows missing configuration without inventing connectivity', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => statusFixture }),
    );
    renderPage();
    const connections = await screen.findByRole('table', { name: 'Data connections' });
    expect(
      within(connections).getByRole('rowheader', { name: 'Supabase Database' }),
    ).toBeInTheDocument();
    expect(
      within(connections).getByRole('cell', { name: 'Configuration required' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Configuration' })).toBeInTheDocument();
    expect(screen.getByText('Disabled')).toBeInTheDocument();
  });

  it('recovers from an offline backend when retry succeeds', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValue({ ok: true, json: async () => statusFixture });
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    expect(await screen.findByText('Local backend unavailable')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry connection' }));
    expect(await screen.findByText('Supabase Database')).toBeInTheDocument();
  });

  it('only shows connected after an explicit successful connection check', async () => {
    const checked = {
      ...statusFixture,
      components: [{ id: 'fred', name: 'FRED', state: 'connected', message: 'API verified.' }],
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => statusFixture })
      .mockResolvedValueOnce({ ok: true, json: async () => checked });
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    await screen.findByText('Supabase Database');
    expect(screen.queryByText('Connected')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Check connections' }));
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(fetchMock.mock.calls[1][0]).toContain('/api/v1/system/check-connections');
    expect(fetchMock.mock.calls[1][1].method).toBe('POST');
  });
});

it('saves chart startup preferences locally and restores them when Settings reopens', () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => statusFixture }));
  const view = renderPage();
  fireEvent.change(screen.getByLabelText('Default timeframe'), { target: { value: '4H' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'MACD' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Volume' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save chart defaults' }));
  expect(readChartPreferences()).toEqual({
    timeframe: '4H',
    bollingerBands: true,
    volume: false,
    macd: true,
  });
  view.unmount();
  renderPage();
  expect(screen.getByLabelText('Default timeframe')).toHaveValue('4H');
  expect(screen.getByRole('checkbox', { name: 'MACD' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Volume' })).not.toBeChecked();
});
