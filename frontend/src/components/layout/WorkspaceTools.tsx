import { Expand, BookMarked, Info, CircleHelp, TableProperties } from 'lucide-react';
import { ToolbarButton } from '../common/ToolbarButton';
import type { WorkspaceDialog } from '../../stores/workspace';

/** App commands live outside the native widget; no iframe command bridge is assumed. */
export function WorkspaceTools({
  onOpen,
  onFullscreen,
  error,
  activePanel,
}: {
  onOpen: (dialog: WorkspaceDialog) => void;
  onFullscreen: () => void;
  error: string;
  activePanel: 'watchlist' | 'info' | 'data' | null;
}) {
  return (
    <aside className="workspace-tools" aria-label="5 Icon Sidebar">
      <div role="group" aria-label="Workspace display">
        <ToolbarButton icon={Expand} label="Fullscreen" onClick={onFullscreen} iconOnly />
      </div>
      <div role="group" aria-label="Research panels">
        <ToolbarButton
          icon={BookMarked}
          label="Research watchlist"
          active={activePanel === 'watchlist'}
          onClick={() => onOpen('research-watchlist')}
          iconOnly
        />
        <ToolbarButton
          icon={Info}
          label="Research symbol information"
          active={activePanel === 'info'}
          onClick={() => onOpen('details')}
          iconOnly
        />
        <ToolbarButton
          icon={TableProperties}
          label="Research Data Window"
          active={activePanel === 'data'}
          onClick={() => onOpen('data-window')}
          iconOnly
        />
        <ToolbarButton
          icon={CircleHelp}
          label="Chart help"
          onClick={() => onOpen('help')}
          iconOnly
        />
      </div>
      {error && (
        <p className="workspace-action-error" role="status">
          {error}
        </p>
      )}
    </aside>
  );
}
