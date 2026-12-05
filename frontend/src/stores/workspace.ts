import { create } from 'zustand';

type ChartSelection = { symbol: string; interval: string };
export type WorkspaceDialog =
  'research-watchlist' | 'add-watchlist' | 'details' | 'data-window' | 'help' | null;
type WorkspaceState = {
  sidebarPanel: 'watchlist' | 'info' | 'data' | null;
  setSidebarPanel: (sidebarPanel: 'watchlist' | 'info' | 'data' | null) => void;
  chartSelection: ChartSelection;
  setChartSelection: (selection: ChartSelection) => void;
  dialog: WorkspaceDialog;
  setDialog: (dialog: WorkspaceDialog) => void;
};
export const useWorkspace = create<WorkspaceState>((set) => ({
  sidebarPanel: 'watchlist',
  setSidebarPanel: (sidebarPanel) => set({ sidebarPanel }),
  chartSelection: { symbol: 'NASDAQ:AAPL', interval: 'D' },
  setChartSelection: (chartSelection) => set({ chartSelection }),
  dialog: null,
  setDialog: (dialog) => set({ dialog }),
}));
