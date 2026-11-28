/**
 * The difficulty curve: what every level from 1 to LAST_AUTHORED_LEVEL looks
 * like (tank size, colors, timer, target stuck rate). scripts/generate-levels.ts
 * builds levels from it and scripts/validate-levels.ts checks them against it.
 *
 * "Stuck rate" = share of random playouts that get stuck (generator.stuckRate):
 * higher = a careless player loses more often.
 */
import type { Band } from './generator';

export const LAST_AUTHORED_LEVEL = 300;
/** Levels past LAST_AUTHORED_LEVEL replay this range (see endless.ts). */
export const ENDLESS_FROM = 101;

export type Size = { cols: number; rows: number; colors: number; time: number };

export type Tier = {
  tier: number;
  from: number;
  to: number;
  /** One size, or alternating sizes (by level parity: odd → [0], even → [1]). */
  sizes: readonly Size[];
  /** Stuck-rate target ramps from lo (first level) to hi (last level). */
  lo: number;
  hi: number;
};

export const TIERS: readonly Tier[] = [
  { tier: 1, from: 1, to: 5, sizes: [{ cols: 6, rows: 8, colors: 3, time: 60 }], lo: 0, hi: 0.2 },
  { tier: 2, from: 6, to: 20, sizes: [{ cols: 8, rows: 10, colors: 5, time: 90 }], lo: 0.2, hi: 0.5 },
  { tier: 3, from: 21, to: 50, sizes: [{ cols: 8, rows: 12, colors: 6, time: 105 }], lo: 0.35, hi: 0.6 },
  { tier: 4, from: 51, to: 100, sizes: [{ cols: 10, rows: 12, colors: 7, time: 120 }], lo: 0.45, hi: 0.7 },
  {
    tier: 5,
    from: 101,
    to: 300,
    sizes: [
      { cols: 8, rows: 12, colors: 6, time: 95 },
      { cols: 10, rows: 12, colors: 7, time: 110 },
    ],
    lo: 0.55,
    hi: 0.75,
  },
];

/** Half-width of the accepted stuck-rate band around the target. */
export const BAND_TOLERANCE = 0.05;
/** A breather sits this far below the curve. */
export const BREATHER_DROP = 0.25;
/** Levels 1-4 of each block of 5 climb this much per step (sawtooth). */
export const SAW_STEP = 0.02;

export type LevelPlan = Size & {
  id: number;
  tier: number;
  /** Every 10th level: top of its tier's range. */
  hard: boolean;
  /** 5th level of each block of 5 (unless hard): clearly easier. */
  breather: boolean;
  /** Level 1: the guaranteed easy layout. */
  tutorial: boolean;
  band: Band;
};

export function tierFor(id: number): Tier {
  const t = TIERS.find((x) => id >= x.from && id <= x.to);
  if (!t) throw new Error(`level ${id} is outside the curve (1-${LAST_AUTHORED_LEVEL})`);
  return t;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

export function planLevel(id: number): LevelPlan {
  const t = tierFor(id);
  const size = t.sizes.length > 1 ? t.sizes[(id + 1) % 2] : t.sizes[0];
  const hard = id % 10 === 0;
  const breather = !hard && id % 5 === 0;
  const p = t.to > t.from ? (id - t.from) / (t.to - t.from) : 0;
  const curve = t.lo + (t.hi - t.lo) * p;
  const pos = (id - 1) % 5; // 0..4 within its block of 5
  let target: number;
  if (hard) target = t.hi;
  else if (breather) target = Math.max(0, curve - BREATHER_DROP);
  else target = Math.min(t.hi, curve + pos * SAW_STEP);
  target = round2(clamp01(target));
  return {
    id,
    tier: t.tier,
    ...size,
    hard,
    breather,
    tutorial: id === 1,
    band: { min: round2(clamp01(target - BAND_TOLERANCE)), max: round2(clamp01(target + BAND_TOLERANCE)), target },
  };
}

/** Levels where the tank gets bigger than anything before (for the "Bigger tank!" banner). */
export function isBiggerTank(id: number): boolean {
  if (id <= 1 || id > LAST_AUTHORED_LEVEL) return false;
  const cells = (l: number) => {
    const t = tierFor(l);
    return Math.max(...t.sizes.map((s) => s.cols * s.rows));
  };
  return tierFor(id).from === id && cells(id) > cells(id - 1);
}
