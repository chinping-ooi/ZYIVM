import { API_BASE_URL } from './api';

export type Snapshot = {
  id: number;
  kind: 'financial' | 'macro';
  subject: string;
  provider: string;
  retrieved_at: string;
  fingerprint: string;
};
export type ResearchEvent = {
  kind: string;
  name: string;
  announced: string;
  effective: string;
  actual: number | null;
  expected: number | null;
  previous: number | null;
  unit: string;
  revision: string;
  source_url: string;
};
export type FinancialReport = {
  period_start: string;
  period_end: string;
  published: string;
  basis: string;
  currency: string;
  revision: string;
  source_url: string;
  values: Record<string, number | null>;
  metrics: Record<string, number | null>;
  events: ResearchEvent[];
};
export type MacroObservation = {
  date: string;
  value: number | null;
  published?: string;
  revision?: string;
  vintage_start?: string;
  vintage_end?: string;
};
export type ResearchDetail = Snapshot & {
  payload: unknown;
  analysis: {
    reports?: FinancialReport[];
    observations?: MacroObservation[];
    name?: string;
    unit?: string;
    frequency?: string;
    vintage?: string;
    availability?: string;
    unavailable_reason?: string;
    source_url?: string;
    events?: ResearchEvent[];
  };
};
export async function researchRequest<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/api/v1/research${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(65000),
  });
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error?.message ?? `Research request failed (HTTP ${response.status}).`);
  }
  return result as T;
}
