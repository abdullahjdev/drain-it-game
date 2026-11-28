/**
 * Web-only screenshot aid: `?slowmo=4` plays every animation 4x slower (so the
 * store-screenshot script can catch droplets mid-air). 1 everywhere else,
 * including native, tests and scripts/make-sounds.ts.
 */
function webSlowmo(): number {
  // Native has no location (and RN's URLSearchParams.get may throw): bail out first.
  const search = (globalThis as { location?: { search?: string } }).location?.search;
  if (!search) return 1;
  const n = Number(/[?&]slowmo=(\d+)/.exec(search)?.[1]);
  return n > 1 && n <= 10 ? 1 / n : 1;
}

/**
 * Playtest knobs. Everything gameplay-feel related lives here so it can be
 * tweaked in one place during the fun check. Durations are in ms at speed 1.
 */
export const TUNING = {
  /** Overrides every level's time (seconds) when not null. */
  levelTimeOverride: null as number | null,
  freezeSeconds: 20,
  continueSeconds: 30,
  /** Timer bar turns orange at/below this many seconds, red + pulse at/below danger. */
  timerWarnAt: 30,
  timerDangerAt: 10,
  /** Undo also puts the timer back to where it was before the move (prototype behaviour). */
  undoRestoresTime: true,
  /** Level 1 shows the solver's first move as a hint. */
  autoHintOnLevel1: true,

  /** Multiplies every animation speed: 2 = twice as fast, 0.5 = slow motion. */
  animationSpeed: webSlowmo(),
  introBannerMs: 1100,
  highlightMs: 120,
  dropStaggerMs: 35,
  dropFlightMs: 430,
  /** Arc height of a flying droplet, as a fraction of the flight distance. */
  dropArc: 0.35,
  /**
   * Pour "bloop" starts this much before the drop lands (covers audio output latency).
   * Pour timings are baked into the pour sound files: run scripts/make-sounds.ts after changing them.
   */
  soundLeadMs: 15,
  bucketCompleteMs: 620,
  /** Extra delay between two buckets completing on the same move. */
  bucketCompleteStaggerMs: 140,
  /** From the winning pour to the win card (glow → confetti → card). Keep ≤ 1200. */
  winModalDelayMs: 1000,
  loseModalDelayMs: 400,
  toastMs: 1800,

  // ---- launch ----
  /** Loading screen → first screen crossfade. */
  loadingFadeMs: 250,

  // ---- UI / popups (players have zero patience) ----
  /** Every popup: fade + scale 0.92→1 with one tiny overshoot. Keep ≤ 200. */
  modalInMs: 180,
  modalFromScale: 0.92,
  /** Easing.back() overshoot for popups; 1.2 ≈ 2-3%. */
  modalBack: 1.2,
  /** Closing a popup: fade. Keep ≤ 150. */
  modalOutMs: 140,
  /** Win stars pop in after the card is up (buttons are usable immediately). */
  starFirstDelayMs: 150,
  starStaggerMs: 120,
  starPopMs: 220,
  /** Coin counter tick-up and flying coins. */
  counterTickMs: 600,
  coinFlyMs: 650,
  /** After collecting, wait for the coins to land before going home. */
  collectToHomeMs: 900,
  /** Map: delay before a newly unlocked node flips from locked to current. */
  unlockNodeDelayMs: 350,
  unlockNodeMs: 300,
};

/** Duration scaled by TUNING.animationSpeed. */
export function ms(duration: number): number {
  return Math.round(duration / TUNING.animationSpeed);
}
