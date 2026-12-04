import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

afterEach(() => vi.unstubAllGlobals());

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
    expect(await screen.findByText('Supabase Database')).toBeInTheDocument();
    expect(screen.getByText('Configuration required')).toBeInTheDocument();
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
