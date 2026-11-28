/**
 * When things happen during a pour, in ms after the tap. Shared by the game
 * (GameScreen schedules the animation from it) and by scripts/make-sounds.ts,
 * which bakes the whole pour's audio (bloops + bucket completions) into one
 * file played at tap time, so no sound call happens while drops fly.
 *
 * The baked files are rendered at TUNING.animationSpeed = 1; re-run
 * make-sounds after changing any timing used here.
 */
import { ms, TUNING } from './tuning';

/** Drops fly this long after the pop starts (the pop's lift before the flight). */
export const LAUNCH_DELAY_MS = 60;
/** Completion starts this long after the last drop landed. */
export const SETTLE_MS = 40;
/** The coin clink follows the completion chime by this much. */
export const COIN_CLINK_MS = 40;

/** Pre-rendered pour files: pour_<drops>_c<completions>. */
export const POUR_SEQ_MAX_DROPS = 16;
export const POUR_SEQ_MAX_DONE = 2;
/** Bloop pitch rises per drop up to this step, then stays. */
export const POUR_MAX_STEP = 7;

export function pourTimeline(drops: number, completions: number) {
  const hl = ms(TUNING.highlightMs);
  const stagger = ms(TUNING.dropStaggerMs);
  const flight = ms(TUNING.dropFlightMs);
  const launch = ms(LAUNCH_DELAY_MS);
  const gap = ms(TUNING.bucketCompleteStaggerMs);
  /** Drop j leaves the tank (relative to the launch command). */
  const dropDelay = (j: number) => j * stagger + launch;
  /** Drop j lands (relative to the tap). */
  const landAt = (j: number) => hl + dropDelay(j) + flight;
  const lastLand = landAt(Math.max(0, drops - 1));
  const completeAt = (n: number) => lastLand + SETTLE_MS + n * gap;
  return {
    highlight: hl,
    flight,
    dropDelay,
    landAt,
    /** The bloop starts slightly early to cover audio output latency. */
    bloopAt: (j: number) => landAt(j) - TUNING.soundLeadMs,
    bloopStep: (j: number) => Math.min(j, POUR_MAX_STEP),
    /** Last drop landed + settle: cells are cleared, completions begin (relative to launch). */
    settle: lastLand - hl + SETTLE_MS,
    completeAt,
    /** From the first completion to the end of the pour. */
    completionsMs: completions > 0 ? (completions - 1) * gap + ms(TUNING.bucketCompleteMs) : 0,
  };
}

/** The pre-rendered file for a pour (bigger pours / 3+ completions need boosters and reuse the largest). */
export function pourSoundFile(drops: number, completions: number): `pour_${number}_c${number}` {
  const n = Math.max(1, Math.min(POUR_SEQ_MAX_DROPS, drops));
  const k = Math.max(0, Math.min(POUR_SEQ_MAX_DONE, completions));
  return `pour_${n}_c${k}`;
}

// ---- coins flying to the pill (win collect, daily reward) ----
export const COIN_FLY_STAGGER_MS = 40;
/** One clink every other coin (what the old 55 ms throttle produced). */
export const COIN_TICK_EVERY_MS = 80;
export const COIN_TICKS_MAX = 8;
/** First coin reaches the pill (relative to the coinFly call). */
export const coinFirstArrivalMs = () => ms(TUNING.coinFlyMs) * 0.95;

export function coinsSoundFile(coins: number): `coins_${number}` {
  const ticks = Math.max(1, Math.min(COIN_TICKS_MAX, Math.floor(((coins - 1) * COIN_FLY_STAGGER_MS) / COIN_TICK_EVERY_MS) + 1));
  return `coins_${ticks}`;
}
