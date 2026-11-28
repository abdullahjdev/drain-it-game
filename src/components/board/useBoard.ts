import { useMemo } from 'react';
import { useFrameCallback, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';

import { TUNING } from '@/config/tuning';
import type { Bucket, Color, Grid } from '@/engine';
import {
  clockStep,
  CONFETTI_POOL,
  DROP_POOL,
  POP_POOL,
  reapDrops,
  SPARK_POOL,
  T,
  type CellTimes,
  type Confetto,
  type Drop,
  type Pop,
  type Spark,
} from './boardAnim';
import { SLOTS, type Pt } from './geometry';

export type CellState = CellTimes & { color: number[] };

export type BoardState = {
  /** Drives every clock-based animation; advances while something animates (see clockStep). */
  clock: SharedValue<number>;
  cells: SharedValue<CellState>;
  drops: SharedValue<Drop[]>;
  dropColor: SharedValue<number>;
  sparks: SharedValue<Spark[]>;
  pops: SharedValue<Pop[]>;
  confetti: SharedValue<Confetto[]>;
  hint: SharedValue<number>;
  ice: SharedValue<number>;
  won: SharedValue<number>;
  tankShake: SharedValue<number>;
  rowShake: SharedValue<number>;
  fills: SharedValue<number>[];
  bucketColors: SharedValue<number[]>;
  completes: SharedValue<number>[];
  unlocks: SharedValue<number>[];
};

export type DropSpec = { from: Pt; to: Pt; delay: number; dur: number; size: number };

const minus = (n: number) => new Array<number>(n).fill(-1);
/** Drop arc height as a fraction of the flight distance. */
const arcK = TUNING.dropArc;

/**
 * All board state in shared values, plus a JS command API. Commands run on
 * the UI thread (one scheduleOnUI per event) and stamp start times with the
 * board clock, so a pour never renders React.
 */
export function useBoard(n: number) {
  const t = useSharedValue(0); // always-running UI time
  const clock = useSharedValue(0); // what drawings read; only moves while needed
  const busyUntil = useSharedValue(0);
  const cells = useSharedValue<CellState>({ color: minus(n), hlOn: minus(n), hlOff: minus(n), pop: minus(n), wob: minus(n), app: minus(n) });
  const drops = useSharedValue<Drop[]>(Array.from({ length: DROP_POOL }, () => ({ start: -1, dur: 1, fx: 0, fy: 0, tx: 0, ty: 0, side: 0, arc: 0, size: 0 })));
  const dropNext = useSharedValue(0);
  const dropColor = useSharedValue(0);
  const sparks = useSharedValue<Spark[]>(Array.from({ length: SPARK_POOL }, () => ({ start: -1, x: 0, y: 0, angle: 0, dist: 0, size: 0 })));
  const sparkNext = useSharedValue(0);
  const pops = useSharedValue<Pop[]>(Array.from({ length: POP_POOL }, () => ({ start: -1, x: 0, y: 0 })));
  const popNext = useSharedValue(0);
  const confetti = useSharedValue<Confetto[]>(Array.from({ length: CONFETTI_POOL }, () => ({ start: -1, x: 0, y: 0, vx: 0, vy: 0, spin: 0, size: 0 })));
  const confettiNext = useSharedValue(0);
  const hint = useSharedValue(-1);
  const ice = useSharedValue(0);
  const won = useSharedValue(0);
  const tankShake = useSharedValue(0);
  const rowShake = useSharedValue(0);
  const f0 = useSharedValue(0);
  const f1 = useSharedValue(0);
  const f2 = useSharedValue(0);
  const f3 = useSharedValue(0);
  const bucketColors = useSharedValue<number[]>([-1, -1, -1, -1]);
  const c0 = useSharedValue(0);
  const c1 = useSharedValue(0);
  const c2 = useSharedValue(0);
  const c3 = useSharedValue(0);
  const u0 = useSharedValue(0);
  const u1 = useSharedValue(0);
  const u2 = useSharedValue(0);
  const u3 = useSharedValue(0);

  useFrameCallback((f) => {
    // Absolute frame time: timeSinceFirstFrame restarts whenever this callback is
    // re-registered (every GameScreen render), which made the clock jump back.
    t.value = f.timestamp;
    // Runs while busy, while the hint pulses and while any drop flies; always
    // steps past the busy window (see clockStep), and retires overdue drops.
    const step = clockStep(t.value, clock.value, busyUntil.value, hint.value >= 0, drops.value);
    if (step.reap)
      drops.modify((p) => {
        'worklet';
        return reapDrops(p, t.value);
      });
    if (step.clock !== clock.value) clock.value = step.clock;
  });

  return useMemo(() => {
    const fills = [f0, f1, f2, f3];
    const completes = [c0, c1, c2, c3];
    const unlocks = [u0, u1, u2, u3];
    const state: BoardState = {
      clock,
      cells,
      drops,
      dropColor,
      sparks,
      pops,
      confetti,
      hint,
      ice,
      won,
      tankShake,
      rowShake,
      fills,
      bucketColors,
      completes,
      unlocks,
    };

    const busy = (ms: number) => {
      'worklet';
      busyUntil.set(Math.max(busyUntil.value, t.value + ms));
      clock.set(t.value);
    };

    const shake = (sv: SharedValue<number>, amp: number[], d: number) =>
      sv.set(withSequence(...amp.map((a) => withTiming(a, { duration: d })), withTiming(0, { duration: d })));

    const api = {
      state,

      /** Show a grid. `appear`: cells that were empty pop in (undo / restart). */
      setGrid(grid: Grid, appear: boolean) {
        const colors = grid.slice() as number[];
        scheduleOnUI(() => {
          'worklet';
          const now = t.value;
          cells.modify((c) => {
            'worklet';
            for (let i = 0; i < c.color.length; i++) {
              if (appear && c.color[i] < 0 && colors[i] >= 0) c.app[i] = now;
              c.color[i] = colors[i];
              c.hlOn[i] = -1;
              c.hlOff[i] = -1;
              c.pop[i] = -1;
            }
            return c;
          });
          busy(T.appear);
        });
      },

      highlight(group: number[]) {
        scheduleOnUI(() => {
          'worklet';
          const now = t.value;
          cells.modify((c) => {
            'worklet';
            for (const i of group) {
              c.hlOn[i] = now;
              c.hlOff[i] = -1;
            }
            return c;
          });
          busy(T.hl);
        });
      },

      /** End the highlight, pop `pops` (cell → delay ms), wobble the leftovers. */
      launch(group: number[], pops: [number, number][], leftovers: number[]) {
        // (Computed here: a worklet's closure is a copy, so it can't accumulate into outer lets.)
        const last = pops.reduce((m, [, d]) => Math.max(m, d), 0);
        scheduleOnUI(() => {
          'worklet';
          const now = t.value;
          cells.modify((c) => {
            'worklet';
            for (const i of group) c.hlOff[i] = now;
            for (const [i, d] of pops) c.pop[i] = now + d;
            for (const i of leftovers) c.wob[i] = now;
            return c;
          });
          busy(Math.max(last + T.popUp + T.popDown, T.wobStep * 6) + 20);
        });
      },

      wobble(cell: number) {
        scheduleOnUI(() => {
          'worklet';
          const now = t.value;
          cells.modify((c) => {
            'worklet';
            c.wob[cell] = now;
            return c;
          });
          busy(T.wobStep * 6);
        });
      },

      /** After a pour: poured cells are gone for good. */
      clearCells(poured: number[]) {
        scheduleOnUI(() => {
          'worklet';
          cells.modify((c) => {
            'worklet';
            for (const i of poured) {
              c.color[i] = -1;
              c.pop[i] = -1;
              c.hlOn[i] = -1;
              c.hlOff[i] = -1;
            }
            return c;
          });
        });
      },

      /** Launch all drops of a pour in one go (they share one color). */
      pourDrops(specs: DropSpec[], color: Color) {
        const sides = specs.map(() => (Math.random() - 0.5) * 120);
        const last = specs.reduce((m, s) => Math.max(m, s.delay + s.dur), 0);
        scheduleOnUI(() => {
          'worklet';
          const now = t.value;
          dropColor.value = color;
          drops.modify((pool) => {
            'worklet';
            specs.forEach((s, j) => {
              const k = dropNext.value;
              dropNext.value = (k + 1) % pool.length;
              const dist = Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y);
              pool[k] = { start: now + s.delay, dur: s.dur, fx: s.from.x, fy: s.from.y, tx: s.to.x, ty: s.to.y, side: sides[j], arc: dist * arcK, size: s.size };
            });
            return pool;
          });
          busy(last + 20);
        });
      },

      sparkles(at: Pt, count = 12, radius = 46) {
        const rs = Array.from({ length: count }, (_, i) => ({
          angle: (i / count) * Math.PI * 2 + Math.random() * 0.5,
          dist: radius * (0.6 + Math.random() * 0.6),
          size: 14 + Math.random() * 12,
          delay: Math.random() * 60,
        }));
        scheduleOnUI(() => {
          'worklet';
          const now = t.value;
          sparks.modify((pool) => {
            'worklet';
            for (const r of rs) {
              const k = sparkNext.value;
              sparkNext.value = (k + 1) % pool.length;
              pool[k] = { start: now + r.delay, x: at.x, y: at.y, angle: r.angle, dist: r.dist, size: r.size };
            }
            return pool;
          });
          busy(T.spark + 80);
        });
      },

      /** The "+5" pop floating up from a bucket. */
      coinPop(at: Pt) {
        scheduleOnUI(() => {
          'worklet';
          const now = t.value;
          pops.modify((pool) => {
            'worklet';
            const k = popNext.value;
            popNext.value = (k + 1) % pool.length;
            pool[k] = { start: now, x: at.x, y: at.y };
            return pool;
          });
          busy(T.coinPop);
        });
      },

      confetti(at: Pt, count = 34) {
        const rs = Array.from({ length: count }, () => ({
          vx: (Math.random() - 0.5) * 520,
          vy: -380 - Math.random() * 420,
          spin: (Math.random() - 0.5) * 900,
          size: 18 + Math.random() * 14,
          delay: Math.random() * 180,
        }));
        scheduleOnUI(() => {
          'worklet';
          const now = t.value;
          confetti.modify((pool) => {
            'worklet';
            for (const r of rs) {
              const k = confettiNext.value;
              confettiNext.value = (k + 1) % pool.length;
              pool[k] = { start: now + r.delay, x: at.x, y: at.y, vx: r.vx, vy: r.vy, spin: r.spin, size: r.size };
            }
            return pool;
          });
          busy(T.confetti + 200);
        });
      },

      /** Hide every particle and animation (restart). */
      clearFx() {
        scheduleOnUI(() => {
          'worklet';
          drops.modify((p) => {
            'worklet';
            p.forEach((d) => (d.start = -1));
            return p;
          });
          sparks.modify((p) => {
            'worklet';
            p.forEach((d) => (d.start = -1));
            return p;
          });
          pops.modify((p) => {
            'worklet';
            p.forEach((d) => (d.start = -1));
            return p;
          });
          confetti.modify((p) => {
            'worklet';
            p.forEach((d) => (d.start = -1));
            return p;
          });
          busy(0);
        });
      },

      setHint(cell: number | null) {
        hint.set(cell ?? -1);
      },
      setFrozen(frozen: boolean) {
        ice.set(withTiming(frozen ? 1 : 0, { duration: 450 }));
      },
      setWon(isWon: boolean) {
        won.set(isWon ? withTiming(1, { duration: 800 }) : 0);
      },
      shakeTank() {
        shake(tankShake, [-5, 5, -4, 3], 45);
      },
      shakeBuckets() {
        shake(rowShake, [-10, 10, -8, 8, -4], 50);
      },

      // ---- buckets ----
      /** Colors for this pour's buckets (set at tap time, before the first drop lands). */
      setBucketColors(colors: number[]) {
        // The engine only lists unlocked slots; locked ones are empty (-1).
        bucketColors.set(Array.from({ length: SLOTS }, (_, i) => colors[i] ?? -1));
      },
      /** A drop landed: water rises with a little overshoot. */
      fillTo(bi: number, level: number) {
        fills[bi].set(withSpring(level, { damping: 9, stiffness: 180, mass: 0.6 }));
      },
      /** Bucket reached 8: lift, fly off, pop back (all on the UI thread). */
      complete(bi: number) {
        completes[bi].set((v) => v + 1);
      },
      /** The flown-away bucket is empty again. */
      empty(bi: number) {
        fills[bi].set(0);
      },
      unlock(bi: number) {
        unlocks[bi].set((v) => v + 1);
      },
      /** Show engine buckets (undo / restart / continue): colors + quick level change. */
      showBuckets(buckets: readonly Bucket[]) {
        bucketColors.set(Array.from({ length: SLOTS }, (_, i) => buckets[i]?.color ?? -1));
        fills.forEach((f, i) => f.set(withTiming(buckets[i]?.fill ?? 0, { duration: 120 })));
      },
    };
    return api;
    // Shared values are stable for the component's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

export type Board = ReturnType<typeof useBoard>;
