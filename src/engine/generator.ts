import { CAP, COLS, NUM_COLORS, ROWS, START_SLOTS } from './constants';
import { clearFull, emptyBuckets, isEmpty, legalMoves, pour } from './rules';
import { DEFAULT_NODE_LIMIT, solve } from './solver';
import type { Bucket, Cell, Grid } from './types';

export type Rng = () => number;

/** Small seeded PRNG; returns floats in [0, 1). Same seed → same sequence. */
export function mulberry32(seed: number): Rng {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tank shape and how many blocks of each color (each a multiple of CAP; they may differ). */
export type LayoutSpec = { cols: number; rows: number; counts: readonly number[] };

/** The classic 8x10 tank with 5 colors x 16 blocks. */
export const DEFAULT_SPEC: LayoutSpec = { cols: COLS, rows: ROWS, counts: new Array<number>(NUM_COLORS).fill((COLS * ROWS) / NUM_COLORS) };

/**
 * Split cols*rows cells into `colors` counts, each a multiple of CAP and at
 * least one bucket's worth. Spread as evenly as possible; the extra units go to
 * random colors (e.g. 120 cells, 7 colors → 24 + 6 x 16).
 */
export function colorCountsFor(cols: number, rows: number, colors: number, rng: Rng): number[] {
  const cells = cols * rows;
  if (cells % CAP !== 0) throw new Error(`${cols}x${rows} is not a multiple of ${CAP}`);
  const units = cells / CAP;
  if (units < colors) throw new Error(`${cols}x${rows} can't hold ${colors} colors`);
  const counts = new Array<number>(colors).fill(Math.floor(units / colors) * CAP);
  const extra = units % colors;
  const order = shuffle(Array.from({ length: colors }, (_, k) => k), rng);
  for (let i = 0; i < extra; i++) counts[order[i]] += CAP;
  return counts;
}

function shuffle<T>(a: T[], rng: Rng): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * A random "unthinking" player: picks any legal move until it wins or gets
 * stuck. Used to check a level needs a little thought. Returns true if it won.
 */
export function randomPlayout(g0: Grid, slots: number, rng: Rng, cols = COLS): boolean {
  let g: Grid = g0;
  let b: readonly Bucket[] = emptyBuckets(slots);
  for (let s = 0; s < 400; s++) {
    if (isEmpty(g)) return true;
    const ms = legalMoves(g, b, cols);
    if (!ms.length) return false;
    const p = pour(g, b, ms[(rng() * ms.length) | 0]);
    g = p.grid;
    b = clearFull(p.buckets);
  }
  return false;
}

/**
 * Layered layout: rows of short runs (2-5), often continuing the color from the
 * row above, which makes pockets and layers. Color counts come from `spec`.
 * `follow` = chance a run continues the color above (more = chunkier, easier).
 */
export function genLayout(rng: Rng, spec: LayoutSpec = DEFAULT_SPEC, follow = 0.75): Cell[] {
  const { cols, rows } = spec;
  const nc = spec.counts.length;
  const rem = spec.counts.slice();
  const g = new Array<Cell>(cols * rows).fill(-1);
  for (let r = 0; r < rows; r++) {
    let c = 0;
    while (c < cols) {
      let len = Math.min(2 + ((rng() * 4) | 0), cols - c);
      let k = -1;
      if (r > 0 && rng() < follow) {
        const up = g[(r - 1) * cols + c];
        if (rem[up] > 0) k = up;
      }
      if (k < 0) {
        const left = c > 0 ? g[r * cols + c - 1] : -1;
        let tot = 0;
        for (let j = 0; j < nc; j++) if (j !== left) tot += rem[j];
        if (tot === 0) k = left;
        else {
          let x = rng() * tot;
          for (let j = 0; j < nc; j++) {
            if (j === left || rem[j] === 0) continue;
            x -= rem[j];
            if (x < 0) {
              k = j;
              break;
            }
          }
          if (k < 0)
            for (let j = nc - 1; j >= 0; j--)
              if (j !== left && rem[j] > 0) {
                k = j;
                break;
              }
        }
      }
      len = Math.min(len, rem[k]);
      for (let t = 0; t < len; t++) g[r * cols + c + t] = k as Cell;
      rem[k] -= len;
      c += len;
    }
  }
  return g;
}

/**
 * Easy guaranteed layout: colors in a shuffled order, each color's blocks laid
 * contiguously row by row. Every scoop takes a whole color (or fills both
 * buckets), so it is always solvable with 2 slots. On 8x10 x 5 colors this is
 * two full rows per color.
 */
export function fallbackLayout(rng: Rng, spec: LayoutSpec = DEFAULT_SPEC): Cell[] {
  const order = shuffle(Array.from({ length: spec.counts.length }, (_, k) => k as Cell), rng);
  const g: Cell[] = [];
  for (const k of order) for (let i = 0; i < spec.counts[k]; i++) g.push(k);
  return g;
}

/** Strip width for unitsLayout: divides both cols and CAP, preferring 4. */
function stripWidth(cols: number, rows: number): number {
  for (const w of [4, 2, 1]) if (cols % w === 0 && CAP % w === 0 && rows % (CAP / w) === 0) return w;
  return 1;
}

/**
 * "Easy" layout (not in the prototype). The tank is split into independent
 * vertical strips (4 wide on 8 columns, 2 wide on 6 or 10), each a stack of
 * strip-wide chunks. Each color starts as 8-block units (chunks stacked, so one
 * scoop fills a bucket); then `swaps` random chunk swaps break a few units
 * apart, which adds decisions without the many-colors-exposed chaos of genLayout.
 */
export function unitsLayout(rng: Rng, swaps = 2, spec: LayoutSpec = DEFAULT_SPEC): Cell[] {
  const { cols, rows } = spec;
  const w = stripWidth(cols, rows);
  const per = CAP / w; // chunks per unit
  const units: Cell[] = [];
  spec.counts.forEach((n, k) => {
    for (let u = 0; u < n / CAP; u++) units.push(k as Cell);
  });
  shuffle(units, rng);
  const chunks: Cell[] = [];
  for (const u of units) for (let i = 0; i < per; i++) chunks.push(u);
  const strips = cols / w;
  const sides = Array.from({ length: strips }, (_, s) => chunks.slice(s * rows, (s + 1) * rows));
  for (let s = 0; s < swaps; s++) {
    const a = sides[(rng() * strips) | 0];
    const b = sides[(rng() * strips) | 0];
    const i = (rng() * rows) | 0;
    const j = (rng() * rows) | 0;
    [a[i], b[j]] = [b[j], a[i]];
  }
  const g = new Array<Cell>(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) g[r * cols + c] = sides[(c / w) | 0][r];
  return g;
}

export type Difficulty = 'tutorial' | 'easy' | 'think';

/**
 * Target share of random playouts that get stuck. A candidate inside [min, max]
 * is accepted at once; otherwise the one closest to `target` wins.
 */
export const DIFFICULTY_BANDS: Record<Exclude<Difficulty, 'tutorial'>, { min: number; max: number; target: number }> =
  {
    // Uses unitsLayout: genLayout almost never scores this low with 2 slots.
    easy: { min: 0.05, max: 0.25, target: 0.15 },
    // "Easy, but you have to think a little" (the prototype's only setting).
    think: { min: 0.25, max: 0.7, target: 0.45 },
  };

/** A way to make candidate layouts, from easy (few decisions) to hard. */
export type LayoutFamily = { kind: 'units'; swaps: number } | { kind: 'layers'; follow: number } | { kind: 'stripes' };

export function makeLayout(f: LayoutFamily, rng: Rng, spec: LayoutSpec): Cell[] {
  if (f.kind === 'units') return unitsLayout(rng, f.swaps, spec);
  if (f.kind === 'layers') return genLayout(rng, spec, f.follow);
  return fallbackLayout(rng, spec);
}

export type Band = { min: number; max: number; target: number };

export type GenerateOptions = {
  difficulty?: Difficulty;
  /** Tank shape and color counts (default: 8x10, 5 x 16). */
  spec?: LayoutSpec;
  /** Stuck-rate band; overrides the difficulty's band. */
  band?: Band;
  /** Candidate layout families, tried in turn (default from `difficulty`). */
  families?: readonly LayoutFamily[];
  /** Starting slots the level must be solvable with. */
  slots?: number;
  /**
   * Layouts to try. Replaces the prototype's 650ms time budget so output is
   * reproducible. ~5% of solvable genLayouts land in the 'think' band, hence 300.
   */
  maxAttempts?: number;
  solverNodes?: number;
  playouts?: number;
  /** If set, a candidate that screens in-band is re-measured with this many playouts before it counts. */
  confirmPlayouts?: number;
};

export type GeneratedLevel = {
  grid: Cell[];
  /** Share of random playouts that got stuck. */
  stuckRate: number;
  /** A winning tap sequence from the solver. */
  path: number[];
  /** True if fallbackLayout was used (tutorial, or no solvable layout found). */
  fallback: boolean;
  /** True if stuckRate is inside the difficulty band. */
  inBand: boolean;
  attempts: number;
  /** The family that produced the grid. */
  family: LayoutFamily;
};

/** Share of `playouts` random playouts that get stuck. */
export function stuckRate(grid: Grid, slots: number, rng: Rng, playouts: number, cols = COLS): number {
  let stuck = 0;
  for (let p = 0; p < playouts; p++) if (!randomPlayout(grid, slots, rng, cols)) stuck++;
  return stuck / playouts;
}

/** Deterministic: the same seed and options always give the same level. */
export function generateLevel(seed: number, options: GenerateOptions = {}): GeneratedLevel {
  const {
    difficulty = 'think',
    spec = DEFAULT_SPEC,
    slots = START_SLOTS,
    maxAttempts = 300,
    solverNodes = DEFAULT_NODE_LIMIT,
    playouts = 16,
  } = options;
  const rng = mulberry32(seed);
  const cols = spec.cols;

  const fallback = (attempts: number): GeneratedLevel => {
    const family: LayoutFamily = { kind: 'stripes' };
    const grid = fallbackLayout(rng, spec);
    const sol = solve(grid, slots, solverNodes, undefined, cols);
    if (sol.solved !== true) throw new Error(`fallback layout unsolvable with ${slots} slots`);
    return { grid, stuckRate: 0, path: sol.path!, fallback: true, inBand: difficulty === 'tutorial', attempts, family };
  };
  if (difficulty === 'tutorial' && !options.band) return fallback(0);

  const band = options.band ?? DIFFICULTY_BANDS[difficulty === 'tutorial' ? 'easy' : difficulty];
  const families: readonly LayoutFamily[] =
    options.families ?? [difficulty === 'easy' ? { kind: 'units', swaps: 2 } : { kind: 'layers', follow: 0.75 }];
  let best: (GeneratedLevel & { score: number }) | null = null;
  let attempts = 0;
  while (attempts < maxAttempts) {
    const family = families[attempts % families.length];
    attempts++;
    const grid = makeLayout(family, rng, spec);
    const sol = solve(grid, slots, solverNodes, undefined, cols);
    if (sol.solved !== true) continue;
    let rate = stuckRate(grid, slots, rng, playouts, cols);
    const within = (r: number) => r >= band.min && r <= band.max;
    if (options.confirmPlayouts && within(rate)) rate = stuckRate(grid, slots, rng, options.confirmPlayouts, cols);
    const inBand = within(rate);
    const score = Math.abs(rate - band.target);
    if (!best || score < best.score) best = { grid, stuckRate: rate, path: sol.path!, fallback: false, inBand, attempts, family, score };
    if (inBand) break;
  }
  if (!best) return fallback(attempts);
  const { score: _score, ...level } = best;
  return { ...level, attempts };
}
