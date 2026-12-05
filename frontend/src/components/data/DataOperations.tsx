import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../ui/button';
import { fetchJobs, importHistory, syncDaily, type DataResult } from '../../services/market';

const columns = ['timestamp', 'open', 'high', 'low', 'close', 'volume'] as const;

function Result({ result }: { result: DataResult }) {
  return (
    <div role="status" className="data-result">
      <p>
        Instrument {result.instrument_id} · {result.provider_id} · {result.timeframe ?? ''}{' '}
        {result.price_basis?.replaceAll('_', ' ')}
        {result.source_timeframe && result.source_timeframe !== result.timeframe
          ? ` · built from ${result.source_timeframe}`
          : ''}
      </p>
      <p>
        {result.received} received · {result.written} written · {result.failed ?? 0} failed ·{' '}
        {result.duplicates ?? 0} duplicates
      </p>
      {result.issues?.length ? (
        <ul>
          {result.issues.map((issue, index) => (
            <li key={index}>{issue}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function DataOperations({
  databaseConfigured,
  yahooEnabled,
}: {
  databaseConfigured: boolean;
  yahooEnabled: boolean;
}) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState('');
  const jobs = useQuery({
    queryKey: ['market', 'jobs'],
    queryFn: fetchJobs,
    enabled: databaseConfigured,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const refreshJobs = () => void queryClient.invalidateQueries({ queryKey: ['market', 'jobs'] });
  const sync = useMutation({ mutationFn: syncDaily, onSettled: refreshJobs });
  const upload = useMutation({ mutationFn: importHistory, onSettled: refreshJobs });
  const busy = sync.isPending || upload.isPending;

  function submitSync(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    sync.mutate({
      symbol: String(data.get('symbol')).trim().toUpperCase(),
      market: data.get('market') as 'US' | 'MY',
      timeframe: String(data.get('timeframe')),
      start: String(data.get('start')),
      end: String(data.get('end')),
    });
  }

  function submitImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');
    const data = new FormData(event.currentTarget);
    const input = event.currentTarget.elements.namedItem('file') as HTMLInputElement;
    const file = input.files?.[0];
    if (!(file instanceof File) || !file.size || file.size > 10 * 1024 * 1024) {
      setFormError('Choose a nonempty CSV or Parquet file up to 10 MiB.');
      return;
    }
    const mapping: Record<string, unknown> = {
      source: 'import:' + String(data.get('source')).trim(),
      symbol: String(data.get('symbol')).trim().toUpperCase(),
      exchange: data.get('exchange'),
      timeframe: data.get('timeframe'),
      price_basis: data.get('price_basis'),
      source_timezone: data.get('source_timezone'),
      is_closed: data.get('is_closed') === 'on',
    };
    for (const column of columns) {
      mapping[column + '_column'] = data.get(column + '_column') || null;
    }
    const body = new FormData();
    body.set('file', file);
    body.set('file_format', String(data.get('file_format')));
    body.set('mapping', JSON.stringify(mapping));
    upload.mutate(body);
  }

  return (
    <div className="data-operations">
      {!databaseConfigured && (
        <p className="card-note">
          Configure PostgreSQL in backend/.env and apply migrations to use data operations.
        </p>
      )}
      <div className="settings-grid">
        <section className="detail-card">
          <h2>Yahoo stock history</h2>
          <p className="card-note">
            US / Malaysia equities · Exchange sessions · Split-adjusted. End date is exclusive.
            Provider retention limits apply to intraday history.
          </p>
          <form onSubmit={submitSync}>
            <fieldset disabled={!databaseConfigured || !yahooEnabled || busy} className="data-form">
              <label>
                Market
                <select name="market">
                  <option value="US">US Stocks</option>
                  <option value="MY">Malaysia Stocks</option>
                </select>
              </label>
              <label>
                Timeframe
                <select name="timeframe" defaultValue="1D">
                  {['1m', '5m', '15m', '30m', '1H', '2H', '4H', '1D', '1W', '1M'].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              <label>
                Yahoo symbol
                <input
                  name="symbol"
                  required
                  pattern="[A-Za-z0-9][A-Za-z0-9.\-]{0,14}"
                  placeholder="AAPL"
                />
              </label>
              <label>
                Start date (blank for incremental)
                <input name="start" type="date" />
              </label>
              <label>
                End date (exclusive)
                <input name="end" type="date" required />
              </label>
              <Button type="submit">{sync.isPending ? 'Syncing…' : 'Sync history'}</Button>
            </fieldset>
          </form>
          {!yahooEnabled && (
            <p className="card-note">Enable YFINANCE_ENABLED in backend/.env to sync Yahoo data.</p>
          )}
          {sync.error && (
            <p role="alert" className="connection-check-error">
              {sync.error.message}
            </p>
          )}
          {sync.data && <Result result={sync.data} />}
        </section>
        <section className="detail-card">
          <h2>Import CSV / Parquet</h2>
          <form onSubmit={submitImport}>
            <fieldset disabled={!databaseConfigured || busy} className="data-form">
              <label>
                File
                <input name="file" type="file" accept=".csv,.parquet" required />
              </label>
              <label>
                Format
                <select name="file_format">
                  <option value="csv">CSV</option>
                  <option value="parquet">Parquet</option>
                </select>
              </label>
              <label>
                Source name
                <input
                  name="source"
                  required
                  pattern="[a-z0-9][a-z0-9_\-]{0,39}"
                  placeholder="myvendor"
                />
              </label>
              <label>
                Symbol
                <input name="symbol" required placeholder="AAPL" />
              </label>
              <label>
                Exchange
                <select name="exchange">
                  <option value="XNAS">Nasdaq</option>
                  <option value="XNYS">NYSE</option>
                  <option value="XASE">NYSE American</option>
                  <option value="XKLS">Bursa Malaysia</option>
                </select>
              </label>
              <label>
                Timeframe
                <select name="timeframe" required defaultValue="">
                  <option value="" disabled>
                    Select file timeframe
                  </option>
                  {['1m', '5m', '15m', '30m', '1H', '2H', '4H', '1D', '1W', '1M'].map((value) => (
                    <option value={value} key={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Price basis
                <select name="price_basis" required defaultValue="">
                  <option value="" disabled>
                    Select actual price basis
                  </option>
                  <option value="raw">Raw</option>
                  <option value="split_adjusted">Split-adjusted</option>
                  <option value="total_return_adjusted">Total-return adjusted</option>
                </select>
              </label>
              <label>
                Source timezone
                <input name="source_timezone" required placeholder="America/New_York" />
              </label>
              <label className="data-checkbox">
                <input name="is_closed" type="checkbox" />
                These candles are closed
              </label>
              <details className="data-columns">
                <summary>Column mapping</summary>
                {columns.map((column) => (
                  <label key={column}>
                    {column} column
                    <input
                      name={column + '_column'}
                      defaultValue={column}
                      required={column !== 'volume'}
                    />
                  </label>
                ))}
                <p className="card-note">Leave volume column blank when unavailable.</p>
              </details>
              <p className="card-note">
                One symbol and timeframe per file. 10 MiB / 100000 rows maximum. Imported sources
                are stored separately. Invalid rows are excluded and logged.
              </p>
              <Button type="submit">{upload.isPending ? 'Importing…' : 'Import history'}</Button>
            </fieldset>
          </form>
          {(formError || upload.error) && (
            <p role="alert" className="connection-check-error">
              {formError || upload.error?.message}
            </p>
          )}
          {upload.data && <Result result={upload.data} />}
        </section>
      </div>
      <section className="detail-card">
        <div className="section-heading">
          <h2>Operation history</h2>
          <Button
            variant="outline"
            disabled={!databaseConfigured || jobs.isFetching}
            onClick={() => void jobs.refetch()}
          >
            Refresh history
          </Button>
        </div>
        {jobs.isPending && databaseConfigured && <p role="status">Reading operation history…</p>}
        {jobs.error && (
          <p role="alert" className="connection-check-error">
            {jobs.error.message}
          </p>
        )}
        {jobs.data?.length === 0 && (
          <p className="card-note">No sync or import operations recorded.</p>
        )}
        {jobs.data && jobs.data.length > 0 && (
          <div className="data-table">
            <table>
              <thead>
                <tr>
                  <th>Time (Asia/Kuala_Lumpur)</th>
                  <th>Symbol / Source</th>
                  <th>State</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {jobs.data.map((job) => (
                  <tr key={job.id}>
                    <td>
                      {new Date(job.started_at).toLocaleString('en-GB', {
                        timeZone: 'Asia/Kuala_Lumpur',
                      })}
                    </td>
                    <td>
                      {job.symbol}
                      <br />
                      {job.source}
                    </td>
                    <td>
                      {job.state}
                      {job.state === 'running' && (
                        <p className="card-note">Completion unconfirmed</p>
                      )}
                    </td>
                    <td>
                      {job.message ?? 'Awaiting completion'}
                      {job.result && (
                        <p>
                          {job.result.written} written
                          {job.result.issues?.length ? ` · ${job.result.issues.length} issues` : ''}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
