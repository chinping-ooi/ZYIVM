import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DataOperations } from '../components/data/DataOperations';

afterEach(() => vi.unstubAllGlobals());

function renderOperations(configured = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <DataOperations databaseConfigured={configured} yahooEnabled={configured} />
    </QueryClientProvider>,
  );
}

it('keeps operations disabled without PostgreSQL configuration', () => {
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  renderOperations(false);
  expect(screen.getByRole('button', { name: 'Sync history' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Import history' })).toBeDisabled();
  expect(request).not.toHaveBeenCalled();
});

it('uploads explicit source, timezone and column mapping and displays counts', async () => {
  const request = vi.fn().mockImplementation(async (url: string) => ({
    ok: true,
    json: async () =>
      url.endsWith('/imports')
        ? {
            instrument_id: '1',
            provider_id: 'import:vendor',
            received: 3,
            written: 1,
            failed: 1,
            duplicates: 1,
            issues: ['Row 3: invalid timestamp or OHLCV.'],
          }
        : [],
  }));
  vi.stubGlobal('fetch', request);
  renderOperations();
  const section = screen.getByRole('heading', { name: 'Import CSV / Parquet' }).closest('section')!;
  const form = within(section);
  fireEvent.change(form.getByLabelText('File'), {
    target: { files: [new File(['timestamp,open'], 'history.csv', { type: 'text/csv' })] },
  });
  fireEvent.change(form.getByLabelText('Source name'), { target: { value: 'vendor' } });
  fireEvent.change(form.getByLabelText('Symbol'), { target: { value: 'aapl' } });
  fireEvent.change(form.getByLabelText('Timeframe'), { target: { value: '1D' } });
  fireEvent.change(form.getByLabelText('Price basis'), { target: { value: 'split_adjusted' } });
  fireEvent.change(form.getByLabelText('Source timezone'), {
    target: { value: 'America/New_York' },
  });
  fireEvent.submit(form.getByRole('button', { name: 'Import history' }).closest('form')!);
  await waitFor(() =>
    expect(request.mock.calls.some(([url]) => url.endsWith('/imports'))).toBe(true),
  );
  const body = request.mock.calls.find(([url]) => url.endsWith('/imports'))![1].body as FormData;
  expect(JSON.parse(String(body.get('mapping')))).toMatchObject({
    source: 'import:vendor',
    symbol: 'AAPL',
    timeframe: '1D',
    price_basis: 'split_adjusted',
    source_timezone: 'America/New_York',
    timestamp_column: 'timestamp',
    is_closed: false,
  });
  expect(
    await screen.findByText(/3 received · 1 written · 1 failed · 1 duplicates/),
  ).toBeInTheDocument();
  expect(screen.getByText('Row 3: invalid timestamp or OHLCV.')).toBeInTheDocument();
});
