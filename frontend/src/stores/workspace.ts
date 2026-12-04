import { create } from 'zustand';
import { DEFAULT_INSTRUMENT, type Timeframe } from '../constants/market';

type WorkspaceState = {
  instrument: typeof DEFAULT_INSTRUMENT;
  timeframe: Timeframe;
  timezone: string;
  setTimeframe: (timeframe: Timeframe) => void;
  setTimezone: (timezone: string) => void;
};

export const useWorkspace = create<WorkspaceState>((set) => ({
  instrument: DEFAULT_INSTRUMENT,
  timeframe: '1D',
  timezone: 'Asia/Kuala_Lumpur',
  setTimeframe: (timeframe) => set({ timeframe }),
  setTimezone: (timezone) => set({ timezone }),
}));
