import { create } from 'zustand';
import { widgetInterval } from '../components/chart/tradingView';
import { readChartPreferences, type ChartPreferences } from './chartPreferences';

type ChartSelection = { symbol: string; interval: string };
export type WorkspacePanel = 'watchlist' | 'info' | 'data' | 'news' | 'calendar' | null;
type WorkspaceDialog = 'add-watchlist' | 'help' | null;
type WorkspaceState = {
  sidebarPanel: WorkspacePanel;
  setSidebarPanel: (sidebarPanel: WorkspacePanel) => void;
  chartDefaults: ChartPreferences;
  chartSelection: ChartSelection;
  setChartSelection: (selection: ChartSelection) => void;
  dialog: WorkspaceDialog;
  setDialog: (dialog: WorkspaceDialog) => void;
};
const chartDefaults = readChartPreferences();

export const useWorkspace = create<WorkspaceState>((set) => ({
  sidebarPanel: null,
  setSidebarPanel: (sidebarPanel) => set({ sidebarPanel }),
  chartDefaults,
  chartSelection: { symbol: 'NASDAQ:AAPL', interval: widgetInterval(chartDefaults.timeframe) },
  setChartSelection: (chartSelection) => set({ chartSelection }),
  dialog: null,
  setDialog: (dialog) => set({ dialog }),
}));
