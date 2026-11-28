import { describe, expect, it } from 'vitest';

import { getLevel, LEVEL_COUNT } from '../levels';
import {
  CAP,
  colorCounts,
  colorCountsFor,
  createGame,
  endlessSource,
  ENDLESS_FROM,
  exposedCells,
  generateLevel,
  getGroup,
  gridFromString,
  gridProblems,
  isBiggerTank,
  isExposed,
  LAST_AUTHORED_LEVEL,
  legalMoves,
  mulberry32,
  planLevel,
  solve,
  tap,
  TIERS,
  transformFor,
  transformLevel,
  type Cell,
  type GameState,
  type Level,
} from './index';

const SIZES = [
  [6, 8, 3],
  [8, 12, 6],
  [10, 12, 7],
] as const;

/** Grid of `cols` x `rows` from the bottom rows up ('.' = empty). */
function grid(cols: number, rows: number, ...bottomRows: string[]): Cell[] {
  for (const r of bottomRows) if (r.length !== cols) throw new Error(`row "${r}" must be ${cols} chars`);
  return gridFromString('.'.repeat((rows - bottomRows.length) * cols) + bottomRows.join(''), cols * rows);
}

function level(g: Cell[], cols: number, colors = 7, slots = 2): Level {
  return { id: 0, cols, rows: g.length / cols, colors, grid: g, slots, time: 90, tier: 1, hard: false, breather: false, picture: 'flower' };
}

/** Play a solver path with tap() and expect a win. */
function playThrough(lv: Level) {
  const sol = solve(lv.grid, lv.slots, 500_000, undefined, lv.cols);
  expect(sol.solved).toBe(true);
  let s: GameState = createGame(lv);
  let done = 0;
  for (const cell of sol.path!) {
    expect(s.status).toBe('playing');
    const r = tap(s, cell);
    if (r.result.kind !== 'poured') throw new Error(`expected a pour at ${cell}`);
    done += r.result.completedBuckets.length;
    s = r.state;
  }
  expect(s.status).toBe('won');
  expect(done).toBe(lv.grid.length / CAP);
}

describe.each(SIZES)('%ix%i tank', (cols, rows, colors) => {
  const at = (r: number, c: number) => r * cols + c;
  const bottom = rows - 1;

  it('exposure looks at its own column only', () => {
    const row = (s: string) => s.padEnd(cols, '.');
    const g = grid(cols, rows, row('1'), row('0' + '.'.repeat(cols - 2) + '2'));
    expect(isExposed(g, at(bottom - 1, 0), cols)).toBe(true);
    expect(isExposed(g, at(bottom, 0), cols)).toBe(false);
    // Last column: nothing above it, even though the row before ends with blocks.
    expect(isExposed(g, at(bottom, cols - 1), cols)).toBe(true);
    expect(exposedCells(createGame(level(g, cols))).sort((a, b) => a - b)).toEqual([at(bottom - 1, 0), at(bottom, cols - 1)]);
  });

  it("groups don't wrap around the row edge", () => {
    // Row above the bottom ends in a 3; the bottom row starts with a 3: adjacent
    // in index order, but not neighbours in the tank.
    const g = grid(cols, rows, '.'.repeat(cols - 1) + '3', '3' + '.'.repeat(cols - 1));
    expect(getGroup(g, at(bottom - 1, cols - 1), cols)).toEqual([at(bottom - 1, cols - 1)]);
  });

  it('a whole-row group pours and fills a bucket', () => {
    const g = grid(cols, rows, '4'.repeat(cols), '4'.repeat(8 - cols > 0 ? 8 - cols : 0).padEnd(cols, '1'));
    const grp = getGroup(g, at(bottom - 1, 0), cols)!;
    expect(grp.length).toBeGreaterThanOrEqual(Math.min(cols, 8));
    expect(legalMoves(g, [{ color: -1, fill: 0 }], cols).length).toBeGreaterThan(0);
  });

  it('color counts are multiples of 8 but can differ', () => {
    const counts = colorCountsFor(cols, rows, colors, mulberry32(3));
    expect(counts.reduce((a, b) => a + b, 0)).toBe(cols * rows);
    for (const n of counts) {
      expect(n % CAP).toBe(0);
      expect(n).toBeGreaterThanOrEqual(CAP);
    }
  });

  it('generates solvable levels that play through with tap()', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const rng = mulberry32(seed);
      const spec = { cols, rows, counts: colorCountsFor(cols, rows, colors, rng) };
      const gen = generateLevel(seed, { spec, band: { min: 0.1, max: 0.6, target: 0.35 }, families: [{ kind: 'units', swaps: 2 }], maxAttempts: 50 });
      expect(gen.grid).toHaveLength(cols * rows);
      expect(gridProblems(gen.grid, { cols, rows, colors })).toEqual([]);
      playThrough(level(gen.grid, cols, colors));
    }
  });
});

describe('unequal color counts', () => {
  it('120 cells with 7 colors: one color has 24', () => {
    const counts = colorCountsFor(10, 12, 7, mulberry32(1));
    expect(counts.slice().sort((a, b) => b - a)).toEqual([24, 16, 16, 16, 16, 16, 16]);
  });

  it('a 24-block color takes three buckets and still solves', () => {
    const gen = generateLevel(5, { spec: { cols: 10, rows: 12, counts: [24, 16, 16, 16, 16, 16, 16] }, band: { min: 0, max: 1, target: 0.3 } });
    expect(colorCounts(gen.grid, 7)[0]).toBe(24);
    playThrough(level(gen.grid, 10, 7));
  });
});

describe('difficulty curve', () => {
  it('covers 1-300 with no gaps', () => {
    expect(TIERS[0].from).toBe(1);
    for (let i = 1; i < TIERS.length; i++) expect(TIERS[i].from).toBe(TIERS[i - 1].to + 1);
    expect(TIERS.at(-1)!.to).toBe(LAST_AUTHORED_LEVEL);
  });

  it('every 10th level is hard at the top of its tier; the 5th of each block is a breather', () => {
    for (let id = 1; id <= LAST_AUTHORED_LEVEL; id++) {
      const p = planLevel(id);
      expect(p.hard).toBe(id % 10 === 0);
      expect(p.breather).toBe(id % 10 === 5);
      const tier = TIERS[p.tier - 1];
      if (p.hard) expect(p.band.target).toBe(tier.hi);
      if (p.breather && id > 5) expect(p.band.target).toBeLessThan(planLevel(id - 1).band.target - 0.15);
    }
  });

  it('tier 5 alternates 8x12 and 10x12', () => {
    expect([101, 102, 103, 104].map((id) => `${planLevel(id).cols}x${planLevel(id).rows}`)).toEqual(['8x12', '10x12', '8x12', '10x12']);
  });

  it('bigger tank at 6, 21, 51 only', () => {
    const ids = Array.from({ length: LAST_AUTHORED_LEVEL + 20 }, (_, i) => i + 1).filter(isBiggerTank);
    expect(ids).toEqual([6, 21, 51]);
  });

  it('the bundle matches the curve', () => {
    expect(LEVEL_COUNT).toBe(LAST_AUTHORED_LEVEL);
    for (const id of [1, 5, 6, 10, 21, 51, 100, 101, 102, 300]) {
      const l = getLevel(id)!;
      const p = planLevel(id);
      expect([l.cols, l.rows, l.colors, l.time, l.hard, l.breather]).toEqual([p.cols, p.rows, p.colors, p.time, p.hard, p.breather]);
    }
  });
});

describe('endless', () => {
  it('loops levels 101-300 after 300', () => {
    expect(endlessSource(301)).toBe(ENDLESS_FROM);
    expect(endlessSource(500)).toBe(LAST_AUTHORED_LEVEL);
    expect(endlessSource(501)).toBe(ENDLESS_FROM);
    expect(endlessSource(347)).toBe(147);
  });

  it('transforms are seeded and never the identity', () => {
    expect(transformFor(347, 7)).toEqual(transformFor(347, 7));
    for (let id = 301; id < 700; id++) {
      const t = transformFor(id, 6);
      expect(t.mirror || t.perm.some((k, i) => k !== i)).toBe(true);
      expect(t.perm.slice().sort()).toEqual([0, 1, 2, 3, 4, 5]);
    }
  });

  it('mirror + recolor keeps the shape, counts and flags', () => {
    const base = getLevel(147)!;
    const t = transformLevel(base, 347, { mirror: true, perm: [1, 2, 3, 4, 5, 0, 6].slice(0, base.colors) });
    expect(t.id).toBe(347);
    expect([t.cols, t.rows, t.colors, t.hard, t.breather, t.time]).toEqual([base.cols, base.rows, base.colors, base.hard, base.breather, base.time]);
    expect(colorCounts(t.grid, 7).slice().sort()).toEqual(colorCounts(base.grid, 7).slice().sort());
    expect(gridProblems(t.grid, t)).toEqual([]);
    expect(t.grid).not.toEqual(base.grid);
  });

  it('a sample of transformed levels is still solvable (and plays through)', () => {
    for (let id = 301; id <= 900; id += 37) {
      const lv = getLevel(id)!;
      expect(lv.id).toBe(id);
      expect(gridProblems(lv.grid, lv)).toEqual([]);
      expect(solve(lv.grid, lv.slots, 500_000, undefined, lv.cols).solved, `level ${id}`).toBe(true);
    }
    playThrough(getLevel(347)!);
  });
});

describe('hint cap', () => {
  it('a small node limit gives up instead of searching forever', () => {
    const lv = getLevel(100)!;
    const r = solve(lv.grid, lv.slots, 3, undefined, lv.cols);
    expect(r.solved).toBeNull();
    expect(r.nodes).toBeLessThanOrEqual(4);
  });
});
