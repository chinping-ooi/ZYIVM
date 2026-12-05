import {
  Check,
  CircleHelp,
  Database,
  ExternalLink,
  LoaderCircle,
  RefreshCw,
  ServerOff,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '../components/ui/button';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState } from '../components/common/EmptyState';
import { useSystemStatus } from '../hooks/useSystemStatus';
import { DataOperations } from '../components/data/DataOperations';
import { checkConnections } from '../services/api';

export function SystemPage({ settings = false }: { settings?: boolean }) {
  const { data, isPending, isError, isFetching, refetch } = useSystemStatus();
  const queryClient = useQueryClient();
  const connectionCheck = useMutation({
    mutationFn: checkConnections,
    onSuccess: (status) => queryClient.setQueryData(['system', 'status'], status),
  });
  return (
    <div className="content-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">WORKSPACE / {settings ? 'SETTINGS' : 'DATA'}</span>
          <h1>{settings ? 'Workspace settings' : 'Data connections'}</h1>
          <p>
            {settings
              ? 'A private, local foundation for your research.'
              : 'Your sources, configuration and provider readiness in one place.'}
          </p>
        </div>
        <div className="connection-actions">
          <Button
            variant="outline"
            onClick={() => void refetch()}
            disabled={isFetching || connectionCheck.isPending}
          >
            <RefreshCw size={15} className={isFetching ? 'spin' : ''} />
            Refresh status
          </Button>
          <Button
            onClick={() => connectionCheck.mutate()}
            disabled={isPending || isError || connectionCheck.isPending}
          >
            {connectionCheck.isPending && <LoaderCircle size={15} className="spin" />}
            {connectionCheck.isPending ? 'Checking…' : 'Check connections'}
          </Button>
        </div>
      </div>
      <div className="info-banner">
        <ShieldCheck size={19} />
        <div>
          <strong>Local-first. Credentials stay in your backend.</strong>
          <p>
            Configured services are checked once at backend startup. Check connections runs a
            read-only check again. Results expire after 5 minutes; checks within 60 seconds reuse
            the last result. History sync and file imports run only when requested on this page.
          </p>
        </div>
      </div>
      {connectionCheck.isError && (
        <p role="alert" className="connection-check-error">
          Connection check could not complete. Confirm the backend is running and retry.
        </p>
      )}
      {isPending ? (
        <div role="status" className="loading-state">
          <LoaderCircle className="spin" size={24} />
          Reading local backend status…
        </div>
      ) : isError ? (
        <div className="error-panel" role="alert">
          <EmptyState
            icon={ServerOff}
            title="Local backend unavailable"
            action={
              <Button variant="outline" onClick={() => void refetch()}>
                Retry connection
              </Button>
            }
          >
            Start FastAPI at 127.0.0.1:8000, then refresh. The workspace remains available.
          </EmptyState>
        </div>
      ) : (
        <section className="connection-card" aria-labelledby="connection-heading">
          <div className="section-heading">
            <h2 id="connection-heading">
              {settings ? 'System configuration' : 'Infrastructure & providers'}
            </h2>
            <span>
              Last read{' '}
              {new Date(data.checked_at).toLocaleTimeString('en-GB', { timeZone: data.timezone })} ·{' '}
              {data.timezone}
            </span>
          </div>
          <div className="connection-row">
            <div className="connection-icon">
              <Check size={19} />
            </div>
            <div className="connection-description">
              <strong>React Frontend</strong>
              <p>Local workspace is running in your browser.</p>
            </div>
            <StatusBadge state="ready" />
          </div>
          {data.components.map((component) => (
            <div className="connection-row" key={component.id}>
              <div className="connection-icon">
                <Database size={18} />
              </div>
              <div className="connection-description">
                <strong>{component.name}</strong>
                <p>{component.message}</p>
                {component.checked_at && (
                  <p>
                    Checked{' '}
                    {new Date(component.checked_at).toLocaleTimeString('en-GB', {
                      timeZone: data.timezone,
                    })}{' '}
                    · {data.timezone}
                  </p>
                )}
              </div>
              <StatusBadge state={component.state} />
            </div>
          ))}
        </section>
      )}
      {!settings && data && (
        <DataOperations
          databaseConfigured={data.components.some(
            (c) => c.id === 'database' && c.state !== 'configuration_required',
          )}
          yahooEnabled={data.components.some((c) => c.id === 'yfinance' && c.state !== 'disabled')}
        />
      )}
      <div className="settings-grid">
        <section className="detail-card">
          <div className="section-heading">
            <h2>{settings ? 'Display & configuration' : 'US Stocks data'}</h2>
            <CircleHelp size={17} />
          </div>
          {settings ? (
            <>
              <dl>
                <div>
                  <dt>Appearance</dt>
                  <dd>Light</dd>
                </div>
                <div>
                  <dt>Default display timezone</dt>
                  <dd>{data?.timezone ?? 'Asia/Kuala_Lumpur'}</dd>
                </div>
                <div>
                  <dt>Configuration model</dt>
                  <dd>Single-user shared</dd>
                </div>
              </dl>
              <p className="card-note">
                Persistent business settings require PostgreSQL. Chart timezone can be changed
                temporarily in Supercharts.
              </p>
            </>
          ) : (
            <>
              <p>
                Yahoo daily sync and CSV / Parquet imports persist source-attributed candles in
                PostgreSQL.
              </p>
              <p className="card-note">
                Supercharts displays stored candles and volume. Indicators remain planned.
              </p>
            </>
          )}
        </section>
        <section className="detail-card">
          <div className="section-heading">
            <h2>Configuration guide</h2>
            <ExternalLink size={17} />
          </div>
          <p>
            Edit your local <code>backend/.env</code>. Restart FastAPI after editing it. Frontend
            API URLs are configured in <code>frontend/.env</code>.
          </p>
          <p className="card-note">
            Supabase keys, database credentials and provider secrets belong only in the backend.
            Never use VITE variables for secrets.
          </p>
          <Button asChild variant="outline" size="sm">
            <Link to={settings ? '/data' : '/settings'}>
              {settings ? 'View data connections' : 'Open workspace settings'}
            </Link>
          </Button>
        </section>
      </div>
    </div>
  );
}
