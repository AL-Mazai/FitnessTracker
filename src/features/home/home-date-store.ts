import { create } from 'zustand';

type HomeDateState = {
  selectedDay: string | null;
  selectDay: (day: string | null) => void;
};

export const useHomeDateStore = create<HomeDateState>((set) => ({
  selectedDay: null,
  selectDay: (selectedDay) => set({ selectedDay }),
}));
