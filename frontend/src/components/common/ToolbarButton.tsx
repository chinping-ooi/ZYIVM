import type { LucideIcon } from 'lucide-react';
import { Button } from '../ui/button';

type ToolbarButtonProps = {
  icon: LucideIcon;
  label: string;
  disabled?: boolean;
  planned?: boolean;
  active?: boolean;
  onClick?: () => void;
  iconOnly?: boolean;
};

export function ToolbarButton({
  icon: Icon,
  label,
  disabled,
  planned = disabled,
  active,
  onClick,
  iconOnly,
}: ToolbarButtonProps) {
  const accessibleLabel = planned ? `${label} · Planned` : label;
  return (
    <Button
      variant="ghost"
      size={iconOnly ? 'icon' : 'sm'}
      disabled={disabled}
      onClick={onClick}
      title={accessibleLabel}
      aria-label={accessibleLabel}
      aria-pressed={active}
      className={active ? 'tool-active' : ''}
    >
      <Icon size={17} strokeWidth={1.6} />
      {!iconOnly && <span>{label}</span>}
    </Button>
  );
}
