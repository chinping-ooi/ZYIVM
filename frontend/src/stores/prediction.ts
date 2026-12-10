import { create } from 'zustand';
import type { PredictionTarget } from '../services/prediction';

export type PredictionDraft = {
  seriesKey: string;
  target: PredictionTarget;
  horizonBars: string;
  minTrainLabels: string;
  testBars: string;
  outcomeTarget: string;
  maximumBars: string;
  minimumSeparation: string;
  strictOrder: boolean;
};

export const defaultPredictionDraft: PredictionDraft = {
  seriesKey: '',
  target: 'price_direction',
  horizonBars: '',
  minTrainLabels: '',
  testBars: '',
  outcomeTarget: '2',
  maximumBars: '30',
  minimumSeparation: '0',
  strictOrder: false,
};

type PredictionState = {
  draft: PredictionDraft;
  setDraft: (patch: Partial<PredictionDraft>) => void;
};

export const usePrediction = create<PredictionState>((set) => ({
  draft: defaultPredictionDraft,
  setDraft: (patch) => set((state) => ({ draft: { ...state.draft, ...patch } })),
}));
