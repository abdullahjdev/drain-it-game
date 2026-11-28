import { CAP, COLS } from './constants';
import type { Bucket, Cell, Color, Grid } from './types';

export function emptyBuckets(n: number): Bucket[] {
  const b: Bucket[] = [];
  for (let i = 0; i < n; i++) b.push({ color: -1, fill: 0 });
  return b;
}

export function isEmpty(g: Grid): boolean {
  for (let i = 0; i < g.length; i++) if (g[i] >= 0) return false;
  return true;
}

/**
 * Grids are row by row from the top, `cols` wide (rows = length / cols).
 * Every function that needs the shape takes `cols` (default: the classic 8).
 */

/** A block is exposed if every cell above it in its column is empty. */
export function isExposed(g: Grid, i: number, cols = COLS): boolean {
  if (!(g[i] >= 0)) return false;
  for (let j = i - cols; j >= 0; j -= cols) if (g[j] >= 0) return false;
  return true;
}

/**
 * The connected same-color group reachable from an exposed block. A block may
 * join only if the cell above it is empty or already in the group, so blocks
 * sitting in a "pocket" under another color are left behind.
 * Returns null if `i` is not exposed. The tapped cell is always first.
 */
export function getGroup(g: Grid, i: number, cols = COLS): number[] | null {
  if (!isExposed(g, i, cols)) return null;
  const k = g[i];
  const rows = g.length / cols;
  const inG = new Uint8Array(g.length);
  const list = [i];
  inG[i] = 1;
  // Repeat until stable: a block rejected earlier can become eligible once the
  // block above it joins the group.
  let changed = true;
  while (changed) {
    changed = false;
    for (let a = 0; a < list.length; a++) {
      const p = list[a];
      const r = (p / cols) | 0;
      const c = p % cols;
      const nb: number[] = [];
      if (r > 0) nb.push(p - cols);
      if (r < rows - 1) nb.push(p + cols);
      if (c > 0) nb.push(p - 1);
      if (c < cols - 1) nb.push(p + 1);
      for (const q of nb) {
        if (inG[q] || g[q] !== k) continue;
        const up = q - cols;
        if (up < 0 || g[up] < 0 || inG[up]) {
          inG[q] = 1;
          list.push(q);
          changed = true;
        }
      }
    }
  }
  return list;
}

/** How many blocks of color k the buckets can take right now. */
export function roomFor(b: readonly Bucket[], k: Color): number {
  let r = 0;
  for (const x of b) {
    if (x.color === k) r += CAP - x.fill;
    else if (x.color < 0) r += CAP;
  }
  return r;
}

export type PourResult = {
  grid: Cell[];
  /** Full buckets are left full here; call clearFull() afterwards. */
  buckets: Bucket[];
  color: Color;
  /** Cells poured, topmost first. */
  poured: number[];
  /** Bucket index per poured cell. */
  plan: number[];
  /** Buckets that are full after the pour. */
  completed: number[];
};

/**
 * Pour a group: same-colored bucket(s) first, then empty buckets. Topmost
 * blocks go first; whatever doesn't fit stays in the tank. Pure: returns new
 * grid and buckets.
 */
export function pour(g: Grid, b: readonly Bucket[], group: readonly number[]): PourResult {
  const k = g[group[0]] as Color;
  const grid = g.slice();
  const buckets = b.map((x) => ({ color: x.color, fill: x.fill }));

  const order: number[] = [];
  buckets.forEach((x, i) => {
    if (x.color === k && x.fill < CAP) order.push(i);
  });
  buckets.forEach((x, i) => {
    if (x.color < 0) order.push(i);
  });

  const sorted = group.slice().sort((a, c) => a - c); // smaller index = higher row
  const plan: number[] = [];
  let n = 0;
  for (const bi of order) {
    const x = buckets[bi];
    while (x.fill < CAP && n < sorted.length) {
      x.color = k;
      x.fill++;
      plan.push(bi);
      n++;
    }
    if (n >= sorted.length) break;
  }

  const poured = sorted.slice(0, n);
  for (const p of poured) grid[p] = -1;
  const completed: number[] = [];
  for (const bi of order) if (buckets[bi].fill >= CAP && !completed.includes(bi)) completed.push(bi);
  return { grid, buckets, color: k, poured, plan, completed };
}

/** Empty every full bucket (it has been carried away). */
export function clearFull(b: readonly Bucket[]): Bucket[] {
  return b.map((x) => (x.fill >= CAP ? { color: -1, fill: 0 } : x));
}

/** Top cell of a column, or -1 if the column is empty. */
export function columnTop(g: Grid, c: number, cols = COLS): number {
  for (let i = c; i < g.length; i += cols) {
    if (g[i] >= 0) return i;
  }
  return -1;
}

/**
 * All distinct groups the player can scoop right now (exposed and with some
 * room). Each group starts with its column-top cell, so group[0] is tappable.
 */
export function legalMoves(g: Grid, b: readonly Bucket[], cols = COLS): number[][] {
  const seen = new Uint8Array(g.length);
  const res: number[][] = [];
  for (let c = 0; c < cols; c++) {
    const top = columnTop(g, c, cols);
    if (top < 0 || seen[top]) continue;
    const grp = getGroup(g, top, cols)!;
    for (const q of grp) seen[q] = 1;
    if (roomFor(b, g[top] as Color) > 0) res.push(grp);
  }
  return res;
}

/** Every exposed block (one per non-empty column). */
export function exposedCells(g: Grid, cols = COLS): number[] {
  const res: number[] = [];
  for (let c = 0; c < cols; c++) {
    const top = columnTop(g, c, cols);
    if (top >= 0) res.push(top);
  }
  return res;
}

/** Count of blocks per color. */
export function colorCounts(g: Grid, numColors: number): number[] {
  const counts = new Array<number>(numColors).fill(0);
  for (const x of g) if (x >= 0) counts[x]++;
  return counts;
}
