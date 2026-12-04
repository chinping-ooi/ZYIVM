export type ComponentState =
  | 'ready'
  | 'disabled'
  | 'configuration_required'
  | 'not_checked'
  | 'connected'
  | 'unavailable'
  | 'stale';

export type ComponentStatus = {
  id: string;
  name: string;
  state: ComponentState;
  message: string;
  checked_at?: string | null;
};

export type SystemStatus = {
  app_name: string;
  version: string;
  phase: string;
  timezone: string;
  checked_at: string;
  components: ComponentStatus[];
};

export const STATE_LABELS: Record<ComponentState, string> = {
  ready: 'Ready',
  disabled: 'Disabled',
  configuration_required: 'Configuration required',
  not_checked: 'Configured · Not checked',
  connected: 'Connected',
  unavailable: 'Unavailable',
  stale: 'Check expired',
};

export function isSystemStatus(value: unknown): value is SystemStatus {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Record<string, unknown>;
  return (
    ['app_name', 'version', 'phase', 'timezone', 'checked_at'].every(
      (key) => typeof data[key] === 'string',
    ) &&
    Array.isArray(data.components) &&
    data.components.every((entry: unknown) => {
      if (typeof entry !== 'object' || entry === null) return false;
      const component = entry as Record<string, unknown>;
      return (
        ['id', 'name', 'message'].every((key) => typeof component[key] === 'string') &&
        typeof component.state === 'string' &&
        Object.hasOwn(STATE_LABELS, component.state)
      );
    })
  );
}
