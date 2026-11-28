import { describe, expect, it } from 'vitest';

import { clockStep, dropFrame, LAND_GRACE_MS, reapDrops, type Drop } from './boardAnim';

const drop = (start: number, dur = 430): Drop => ({ start, dur, fx: 0, fy: 0, tx: 100, ty: 200, side: 10, arc: 50, size: 20 });

/** Mirrors useBoard's frame callback over the given frame times. */
function runFrames(frames: number[], pool: Drop[], busyUntil: number, clock0 = 0, hintOn = false) {
  let clock = clock0;
  for (const t of frames) {
    const step = clockStep(t, clock, busyUntil, hintOn, pool);
    if (step.reap) reapDrops(pool, t);
    clock = step.clock;
  }
  return clock;
}

const every = (from: number, to: number, dt: number) => Array.from({ length: Math.floor((to - from) / dt) + 1 }, (_, i) => from + i * dt);
const visible = (pool: Drop[], clock: number) => pool.filter((d) => dropFrame(d, clock) !== null).length;

describe('dropFrame', () => {
  it('is hidden before its start, flies, and is hidden once landed', () => {
    const d = drop(100);
    expect(dropFrame(d, 50)).toBeNull();
    expect(dropFrame(d, 100 + 215)).not.toBeNull();
    expect(dropFrame(d, 100 + 430)).toBeNull();
    expect(dropFrame(d, 100 + 430 + LAND_GRACE_MS + 1)).toBeNull();
  });

  it('starts and ends at the given points', () => {
    const d = drop(0);
    const a = dropFrame(d, 0.001)!;
    const b = dropFrame(d, 429.999)!;
    expect(a.x).toBeCloseTo(0, 1);
    expect(a.y).toBeCloseTo(0, 1);
    expect(b.x).toBeCloseTo(100, 1);
    expect(b.y).toBeCloseTo(200, 1);
  });

  it('draws nothing for an idle pool slot', () => {
    expect(dropFrame(drop(-1), 1000)).toBeNull();
  });
});

describe('board clock', () => {
  it('regression: a long frame past the busy window still lands every drop', () => {
    // 8 drops, 35 ms apart; busy until the last one lands (+20 ms), as pourDrops sets it.
    const pool = Array.from({ length: 8 }, (_, j) => drop(j * 35 + 60));
    const busyUntil = 7 * 35 + 60 + 430 + 20;
    // 120 Hz frames, then one 470 ms hitch right as drops land, then nothing new to do.
    const frames = [...every(0, 400, 8), 870];
    const clock = runFrames(frames, pool, busyUntil);
    expect(clock).toBeGreaterThanOrEqual(busyUntil);
    expect(visible(pool, clock)).toBe(0);
  });

  it('keeps running while drops fly, even with no busy window', () => {
    const pool = [drop(10), drop(45)];
    const clock = runFrames(every(0, 300, 8), pool, 0);
    expect(clock).toBe(296);
    expect(visible(pool, clock)).toBe(2);
    // …and until they have landed.
    const end = runFrames(every(304, 800, 8), pool, 0, clock);
    expect(visible(pool, end)).toBe(0);
  });

  it('snaps overdue drops to landed when the clock jumps (skipped frames, app resume)', () => {
    const pool = [drop(0), drop(35), drop(-1)];
    runFrames([8, 16, 10_000], pool, 0);
    expect(pool.every((d) => d.start === -1)).toBe(true);
  });

  it('reaps only overdue drops', () => {
    const pool = [drop(0), drop(500)];
    reapDrops(pool, 430 + LAND_GRACE_MS + 1);
    expect(pool[0].start).toBe(-1);
    expect(pool[1].start).toBe(500);
  });

  it('never goes backwards', () => {
    const pool = [drop(0)];
    const step = clockStep(100, 200, 1000, false, pool);
    expect(step.clock).toBe(200);
  });

  it('stays still when nothing animates', () => {
    const pool = [drop(-1), drop(-1)];
    expect(runFrames(every(1000, 2000, 8), pool, 500, 520)).toBe(520);
  });

  it('runs for the hint pulse', () => {
    expect(runFrames(every(1000, 2000, 8), [drop(-1)], 0, 0, true)).toBe(2000);
  });
});
