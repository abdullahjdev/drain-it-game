/**
 * Per-frame animation math for the Skia board, as UI-thread worklets.
 *
 * Every animation is stored as a start time (board clock, ms) and evaluated
 * from the clock each frame, so JS only sends one command per event and React
 * never renders during a pour. Timings match the old view-based board.
 */
import { ms, TUNING } from '@/config/tuning';

// Resolved on the JS side: worklets may only capture plain values.
export const T = {
  hl: ms(90),
  popUp: ms(60),
  popDown: ms(170),
  wobStep: ms(55),
  appear: ms(320),
  spark: ms(650),
  coinPop: ms(1000),
  confetti: ms(1900),
  bucketComplete: ms(TUNING.bucketCompleteMs),
};

export const clamp01 = (v: number) => {
  'worklet';
  return v < 0 ? 0 : v > 1 ? 1 : v;
};
export const easeInQuad = (t: number) => {
  'worklet';
  return t * t;
};
export const easeInOutQuad = (t: number) => {
  'worklet';
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
};
export const easeOutCubic = (t: number) => {
  'worklet';
  return 1 - (1 - t) ** 3;
};
export const easeOutQuad = (t: number) => {
  'worklet';
  return 1 - (1 - t) * (1 - t);
};
/** Back-out ease (≈ the old spring's single overshoot). */
export const easeOutBack = (t: number, s = 1.9) => {
  'worklet';
  const u = t - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
};

/** Per-cell timeline arrays (clock ms, -1 = none). */
export type CellTimes = {
  hlOn: number[];
  hlOff: number[];
  pop: number[];
  wob: number[];
  app: number[];
};

export type CellFrame = { scale: number; rot: number; glow: number; elevated: boolean };

const WOB = [0, -9, 8, -6, 4, 0];

/** Scale / rotation (deg) / glow 0..1 of one block at `now`. */
export function cellFrame(i: number, now: number, t: CellTimes): CellFrame {
  'worklet';
  // Highlight glow: 90 ms in, 90 ms out.
  const on = t.hlOn[i];
  const off = t.hlOff[i];
  let glow = on >= 0 ? clamp01((now - on) / T.hl) : 0;
  if (off >= 0 && on >= 0 && off >= on) glow = Math.min(glow, clamp01((off - on) / T.hl)) * (1 - clamp01((now - off) / T.hl));

  let scale: number;
  const p = t.pop[i];
  if (p >= 0) {
    // Holds the highlight scale, then pops up and shrinks away.
    const d = now - p;
    if (d < 0) scale = 1.1;
    else if (d < T.popUp) scale = 1.1 + 0.1 * (d / T.popUp);
    else scale = 1.2 * (1 - easeInQuad(clamp01((d - T.popUp) / T.popDown)));
  } else scale = 1 + 0.1 * glow;

  const a = t.app[i];
  if (a >= 0 && now - a < T.appear) scale *= 0.2 + 0.8 * easeOutBack(clamp01((now - a) / T.appear));

  let rot = 0;
  const w = t.wob[i];
  if (w >= 0) {
    const d = (now - w) / T.wobStep;
    if (d >= 0 && d < WOB.length - 1) {
      const k = Math.floor(d);
      rot = WOB[k] + (WOB[k + 1] - WOB[k]) * (d - k);
    }
  }
  return { scale, rot, glow, elevated: glow > 0 || p >= 0 };
}

/** RSXform for a sprite of size `tile` drawn `size` px wide, centered at (cx, cy), rotated `deg`. */
export function setXform(
  xf: { set: (scos: number, ssin: number, tx: number, ty: number) => void },
  tile: number,
  size: number,
  deg: number,
  cx: number,
  cy: number,
) {
  'worklet';
  const s = size / tile;
  const r = (deg * Math.PI) / 180;
  const scos = s * Math.cos(r);
  const ssin = s * Math.sin(r);
  const h = tile / 2;
  xf.set(scos, ssin, cx - (scos * h - ssin * h), cy - (ssin * h + scos * h));
}

// ---------------------------------------------------------------- particles

export type Drop = { start: number; dur: number; fx: number; fy: number; tx: number; ty: number; side: number; arc: number; size: number };
export type Spark = { start: number; x: number; y: number; angle: number; dist: number; size: number };
export type Pop = { start: number; x: number; y: number };
export type Confetto = { start: number; x: number; y: number; vx: number; vy: number; spin: number; size: number };

export const DROP_POOL = 24;
export const SPARK_POOL = 48;
export const POP_POOL = 4;
export const CONFETTI_POOL = 96;

/** A droplet still unlanded this long after its flight ended is snapped to "landed". */
export const LAND_GRACE_MS = 200;

/**
 * One frame of the board clock. `t` is the always-running frame time; the
 * drawings read `clock`, which only needs to move while something animates
 * (busy window, hint pulse, drops in flight).
 *
 * The clock keeps following `t` until it has passed `busyUntil`: gating on
 * `t <= busyUntil` instead stranded everything mid-animation when one long
 * frame (e.g. a main-thread hitch) jumped `t` past the window: the clock kept
 * its last mid-flight value and droplets froze in the air.
 *
 * `reap`: some droplet is overdue (flight + grace); mark it landed.
 */
export function clockStep(t: number, clock: number, busyUntil: number, hintOn: boolean, drops: readonly Drop[]): { clock: number; reap: boolean } {
  'worklet';
  let flying = false;
  let reap = false;
  for (let i = 0; i < drops.length; i++) {
    const d = drops[i];
    if (d.start < 0) continue;
    if (t - d.start > d.dur + LAND_GRACE_MS) reap = true;
    else flying = true;
  }
  const run = hintOn || flying || reap || clock < busyUntil;
  return { clock: run ? Math.max(clock, t) : clock, reap };
}

/** Retire overdue droplets (start = -1: nothing to draw). Mutates the pool. */
export function reapDrops(pool: Drop[], now: number): Drop[] {
  'worklet';
  for (let i = 0; i < pool.length; i++) {
    const d = pool[i];
    if (d.start >= 0 && now - d.start > d.dur + LAND_GRACE_MS) d.start = -1;
  }
  return pool;
}

/** Droplet arc: returns null when idle or landed. */
export function dropFrame(d: Drop, now: number): { x: number; y: number; size: number } | null {
  'worklet';
  if (d.start < 0 || now - d.start > d.dur + LAND_GRACE_MS) return null;
  const raw = (now - d.start) / d.dur;
  if (raw <= 0 || raw >= 1) return null;
  const v = easeInOutQuad(raw);
  const bump = 4 * v * (1 - v);
  return {
    x: d.fx + (d.tx - d.fx) * v + d.side * bump,
    y: d.fy + (d.ty - d.fy) * v - d.arc * bump,
    size: d.size * (0.7 + bump * 0.45 - v * 0.15),
  };
}

export function sparkFrame(s: Spark, now: number): { x: number; y: number; size: number; rot: number; alpha: number } | null {
  'worklet';
  if (s.start < 0) return null;
  const raw = (now - s.start) / T.spark;
  if (raw <= 0 || raw >= 1) return null;
  const v = easeOutCubic(raw);
  return {
    x: s.x + Math.cos(s.angle) * s.dist * v,
    y: s.y + Math.sin(s.angle) * s.dist * v,
    size: s.size * (0.4 + (1 - v) * 0.8),
    rot: v * 180,
    alpha: 1 - v * v,
  };
}

export function popFrame(p: Pop, now: number): { x: number; y: number; scale: number; alpha: number } | null {
  'worklet';
  if (p.start < 0) return null;
  const raw = (now - p.start) / T.coinPop;
  if (raw < 0 || raw >= 1) return null;
  const v = easeOutQuad(raw);
  return {
    x: p.x,
    y: p.y - 16 - v * 56,
    scale: v < 0.15 ? 0.5 + (v / 0.15) * 0.7 : 1.2 - Math.min(0.2, (v - 0.15) * 0.6),
    alpha: v < 0.7 ? 1 : 1 - (v - 0.7) / 0.3,
  };
}

export function confettoFrame(c: Confetto, now: number): { x: number; y: number; rot: number; alpha: number } | null {
  'worklet';
  if (c.start < 0) return null;
  const raw = (now - c.start) / T.confetti;
  if (raw <= 0 || raw >= 1) return null;
  const s = (raw * T.confetti) / 1000;
  return {
    x: c.x + c.vx * s,
    y: c.y + c.vy * s + 0.5 * 900 * s * s,
    rot: c.spin * s,
    alpha: raw > 0.8 ? (1 - raw) / 0.2 : 1,
  };
}
