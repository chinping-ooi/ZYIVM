import { STATE_LABELS, type ComponentState } from '../../types/system';

export function StatusBadge({ state }: { state: ComponentState }) {
  return <span className={`status-badge status-${state}`}>{STATE_LABELS[state]}</span>;
}
