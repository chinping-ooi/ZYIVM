import { create } from 'zustand';
import { defaultScreenFilters, type ScreenFilters } from '../services/screener';

type ScreenerState = {
  draft: ScreenFilters;
  submitted: ScreenFilters | null;
  screenName: string;
  setDraft: (patch: Partial<ScreenFilters>) => void;
  setScreenName: (screenName: string) => void;
  submit: () => void;
  applySaved: (name: string, filters: ScreenFilters) => void;
};

export const useScreener = create<ScreenerState>((set) => ({
  draft: defaultScreenFilters,
  submitted: null,
  screenName: '',
  setDraft: (patch) => set((state) => ({ draft: { ...state.draft, ...patch } })),
  setScreenName: (screenName) => set({ screenName }),
  submit: () => set((state) => ({ submitted: { ...state.draft } })),
  applySaved: (screenName, filters) =>
    set({ screenName, draft: filters, submitted: { ...filters } }),
}));
