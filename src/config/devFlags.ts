import { create } from 'zustand';

/**
 * Dev-only switches, toggled from the dev sheet (long-press the level pill in
 * game, or the title on home). Not persisted.
 */
type DevSettings = {
  /** usePourPerf logs one "[perf] pour …" line per pour (Metro log). Off by default. */
  perfLog: boolean;
  setPerfLog: (v: boolean) => void;
};

export const useDevSettings = create<DevSettings>()((set) => ({
  perfLog: false,
  setPerfLog: (v) => set({ perfLog: v }),
}));
