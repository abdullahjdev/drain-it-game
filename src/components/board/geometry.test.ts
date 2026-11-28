import { describe, expect, it } from 'vitest';

import { BOOSTER_ROW_H, bucketGeometry, bucketMouth, bucketRowHeight, cellAtWindowPoint, cellCenter, fitControls, MIN_BUCKET, MIN_CELL, tankGeometry } from './geometry';

const area = { x: 14, y: 120, w: 347, h: 382 };

describe('tank geometry', () => {
  it.each([
    [6, 8],
    [8, 10],
    [8, 12],
    [10, 12],
  ])('%ix%i fits the area, centered, with a half-cell window inset', (cols, rows) => {
    const g = tankGeometry(area, cols, rows);
    expect(g.frame.w).toBe(g.cell * (cols + 1));
    expect(g.frame.h).toBe(g.cell * (rows + 1));
    expect(g.frame.w).toBeLessThanOrEqual(area.w);
    expect(g.frame.h).toBeLessThanOrEqual(area.h);
    expect(g.frame.x - area.x).toBeCloseTo(area.x + area.w - (g.frame.x + g.frame.w));
    expect(g.window.x - g.frame.x).toBe(g.cell / 2);
    expect(g.window.w).toBe(g.cell * cols);
    expect(g.window.h).toBe(g.cell * rows);
  });

  it.each([
    [6, 8],
    [8, 10],
    [10, 12],
  ])('%ix%i: every cell center maps back to its own index', (cols, rows) => {
    const g = tankGeometry(area, cols, rows);
    for (let i = 0; i < cols * rows; i++) {
      const c = cellCenter(g, i);
      expect(cellAtWindowPoint(g, c.x - g.window.x, c.y - g.window.y)).toBe(i);
    }
    expect(cellAtWindowPoint(g, -1, 5)).toBe(-1);
    expect(cellAtWindowPoint(g, 5, g.window.h + 1)).toBe(-1);
  });

  it('8x10 on an iPhone SE-sized area gives the old 34 px cell', () => {
    expect(tankGeometry(area, 8, 10).cell).toBe(34);
  });
});

describe('bucket geometry', () => {
  it('spaces 4 slots like space-around and puts the mouth in the bucket', () => {
    const b = bucketGeometry({ x: 14, y: 560, w: 347, h: 90 }, 70);
    expect(b.centers.map((c) => Math.round(c))).toEqual([57, 144, 231, 318]);
    expect(bucketMouth(b, 2)).toEqual({ x: b.centers[2], y: b.top + 70 * 0.45 });
  });
});

describe('fitControls (cells ≥ MIN_CELL, controls shrink first)', () => {
  // iPhone SE: 347 px wide tank area; tank + boosters + buckets share ~535 px.
  const seFree = 535;
  const bucket = 66;
  const tankH = (free: number, c: { booster: number; bucket: number }) => free - c.booster - bucketRowHeight(c.bucket);

  it('keeps default controls when the cells already fit', () => {
    expect(fitControls(seFree, 347, 8, 10, bucket)).toEqual({ booster: BOOSTER_ROW_H, bucket });
  });

  it.each([
    [6, 8],
    [8, 10],
    [8, 12],
    [10, 12],
  ])('%ix%i on an iPhone SE gets cells ≥ %s px', (cols, rows) => {
    const c = fitControls(seFree, 347, cols, rows, bucket);
    const g = tankGeometry({ x: 0, y: 0, w: 347, h: tankH(seFree, c) }, cols, rows);
    expect(g.cell).toBeGreaterThanOrEqual(MIN_CELL);
  });

  it('shrinks the booster row before the buckets, never below the minimums', () => {
    const tight = fitControls(seFree - 20, 347, 10, 12, bucket);
    expect(tight.booster).toBeLessThan(BOOSTER_ROW_H);
    const tighter = fitControls(300, 347, 10, 12, bucket);
    expect(tighter.bucket).toBe(MIN_BUCKET);
    expect(tighter.booster).toBeGreaterThanOrEqual(50);
  });
});
