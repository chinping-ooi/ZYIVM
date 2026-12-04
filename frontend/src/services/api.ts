import { isSystemStatus, type SystemStatus } from '../types/system';

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(
  /\/$/,
  '',
);

async function requestStatus(
  path: string,
  method: string,
  signal?: AbortSignal,
): Promise<SystemStatus> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
      : AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Backend returned HTTP ${response.status}.`);
  const result: unknown = await response.json();
  if (!isSystemStatus(result)) throw new Error('Backend returned an unexpected status response.');
  return result;
}

export function fetchSystemStatus(signal?: AbortSignal): Promise<SystemStatus> {
  return requestStatus('/api/v1/system/status', 'GET', signal);
}

export function checkConnections(): Promise<SystemStatus> {
  return requestStatus('/api/v1/system/check-connections', 'POST');
}
