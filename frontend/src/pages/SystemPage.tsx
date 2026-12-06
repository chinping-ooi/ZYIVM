import { useState } from 'react';
import {
  CHART_TIMEFRAMES,
  readChartPreferences,
  saveChartPreferences,
} from '../stores/chartPreferences';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '../components/ui/button';
import { useSystemStatus } from '../hooks/useSystemStatus';
import { DataOperations } from '../components/data/DataOperations';
import { checkConnections } from '../services/api';
import { STATE_LABELS } from '../types/system';

const INDICATORS = [
  { key: 'bollingerBands', label: 'Bollinger Bands' },
  { key: 'volume', label: 'Volume' },
  { key: 'macd', label: 'MACD' },
] as const;

export function SystemPage() {
  const [preferences, setPreferences] = useState(readChartPreferences);
  const [saveResult, setSaveResult] = useState<'saved' | 'failed' | null>(null);
  const { data, isPending, isError, isFetching, refetch } = useSystemStatus();
  const queryClient = useQueryClient();
  const connectionCheck = useMutation({
    mutationFn: checkConnections,
    onSuccess: (status) => queryClient.setQueryData(['system', 'status'], status),
  });

  return (
    <div className="settings-content">
      <section aria-labelledby="connection-heading">
        <div className="settings-section-heading">
          <h3 id="connection-heading">Data connections</h3>
          <div className="connection-actions">
            <Button
              size="sm"
              variant="outline"
              onClick={() => void refetch()}
              disabled={isFetching || connectionCheck.isPending}
            >
              {isError ? 'Retry connection' : 'Refresh status'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => connectionCheck.mutate()}
              disabled={isPending || isError || connectionCheck.isPending}
            >
              {connectionCheck.isPending ? 'Checking…' : 'Check connections'}
            </Button>
          </div>
        </div>
        {isPending && <p role="status">Reading local backend status…</p>}
        {isError && <p role="alert">Local backend unavailable</p>}
        {connectionCheck.isError && (
          <p role="alert">
            Connection check could not complete. Confirm the backend is running and retry.
          </p>
        )}
        {data && (
          <>
            <p className="settings-table-note">
              Last read{' '}
              {new Date(data.checked_at).toLocaleTimeString('en-GB', { timeZone: data.timezone })} ·{' '}
              {data.timezone}
            </p>
            <table className="settings-table" aria-labelledby="connection-heading">
              <thead>
                <tr>
                  <th scope="col">Service</th>
                  <th scope="col">Status</th>
                  <th scope="col">Details</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">React Frontend</th>
                  <td>{STATE_LABELS.ready}</td>
                  <td>Local workspace is running in your browser.</td>
                </tr>
                {data.components.map((component) => (
                  <tr key={component.id}>
                    <th scope="row">{component.name}</th>
                    <td>{STATE_LABELS[component.state]}</td>
                    <td>
                      {component.message}
                      {component.checked_at && (
                        <small>
                          Checked{' '}
                          {new Date(component.checked_at).toLocaleTimeString('en-GB', {
                            timeZone: data.timezone,
                          })}
                        </small>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>
      <section aria-labelledby="configuration-heading">
        <h3 id="configuration-heading">Configuration</h3>
        <table className="settings-table" aria-labelledby="configuration-heading">
          <thead>
            <tr>
              <th scope="col">Setting</th>
              <th scope="col">Value</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Default timeframe</th>
              <td>
                <select
                  aria-label="Default timeframe"
                  value={preferences.timeframe}
                  onChange={(event) => {
                    const timeframe = CHART_TIMEFRAMES.find(
                      (value) => value === event.target.value,
                    );
                    if (timeframe) setPreferences((current) => ({ ...current, timeframe }));
                    setSaveResult(null);
                  }}
                >
                  {CHART_TIMEFRAMES.map((timeframe) => (
                    <option key={timeframe} value={timeframe}>
                      {timeframe === '1M' ? '1Mon' : timeframe}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
            <tr>
              <th scope="row">Default indicators</th>
              <td>
                <div className="chart-default-indicators">
                  {INDICATORS.map(({ key, label }) => (
                    <label key={key}>
                      <input
                        type="checkbox"
                        checked={preferences[key]}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setPreferences((current) => ({ ...current, [key]: checked }));
                          setSaveResult(null);
                        }}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </td>
            </tr>
            <tr>
              <th scope="row">Appearance</th>
              <td>Light</td>
            </tr>
            <tr>
              <th scope="row">Default display timezone</th>
              <td>{data?.timezone ?? 'Asia/Kuala_Lumpur'}</td>
            </tr>
            <tr>
              <th scope="row">Configuration model</th>
              <td>Single-user shared</td>
            </tr>
            <tr>
              <th scope="row">Backend configuration</th>
              <td>
                <code>backend/.env</code>. Restart FastAPI after changes. Keep credentials here.
              </td>
            </tr>
            <tr>
              <th scope="row">Frontend API URL</th>
              <td>
                <code>frontend/.env</code>
              </td>
            </tr>
          </tbody>
        </table>
        <div className="chart-default-actions">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              try {
                saveChartPreferences(preferences);
                setSaveResult('saved');
              } catch {
                setSaveResult('failed');
              }
            }}
          >
            Save chart defaults
          </Button>
          {saveResult === 'failed' ? (
            <span role="alert">Could not save preferences in this browser.</span>
          ) : (
            <span role="status">
              {saveResult === 'saved' ? 'Saved. ' : ''}Applies the next time you open or refresh
              Zyrels.
            </span>
          )}
        </div>
      </section>
      {data && (
        <DataOperations
          databaseConfigured={data.components.some(
            (c) => c.id === 'database' && c.state !== 'configuration_required',
          )}
          yahooEnabled={data.components.some((c) => c.id === 'yfinance' && c.state !== 'disabled')}
        />
      )}
    </div>
  );
}
