import { describe, expect, it } from 'vitest';

import { LEVEL_COUNT, getLevel } from '../levels';
import {
  CAP,
  COLS,
  N,
  ROWS,
  START_SLOTS,
  addSlot,
  canUndo,
  dumpFullestBucket,
  colorCounts,
  createGame,
  exposedCells,
  generateLevel,
  getGroup,
  getGroupAt,
  gridFromString,
  gridToString,
  isExposed,
  lastMoveCompletedCount,
  parseLevel,
  pour,
  serializeLevel,
  solve,
  tap,
  undo,
  type Bucket,
  type Cell,
  type GameState,
  type Level,
} from './index';

// ---------- helpers ----------

const LEVELS = Array.from({ length: LEVEL_COUNT }, (_, i) => getLevel(i + 1)!);

/**
 * Build a grid from the BOTTOM rows up: pass the last rows of the tank; rows
 * above are empty. Each row is 8 chars, '.' = empty, '0'-'4' = color.
 */
function grid(...bottomRows: string[]): Cell[] {
  for (const r of bottomRows) if (r.length !== COLS) throw new Error(`row "${r}" must be ${COLS} chars`);
  const s = '.'.repeat((ROWS - bottomRows.length) * COLS) + bottomRows.join('');
  return gridFromString(s);
}

/** Cell index for (row, col); row 0 is the top. */
const at = (row: number, col: number) => row * COLS + col;

function level(g: Cell[], slots = START_SLOTS, cols = COLS): Level {
  const rows = g.length / cols;
  return { id: 0, cols, rows, colors: 7, grid: g, slots, time: 90, tier: 1, hard: false, breather: false, picture: 'flower' };
}

/** A game with preset buckets (for pour tests). */
function gameWith(g: Cell[], buckets: Bucket[]): GameState {
  const s = createGame(level(g, buckets.length));
  return { ...s, buckets, status: 'playing' };
}

function tapOk(s: GameState, cell: number) {
  const r = tap(s, cell);
  if (r.result.kind !== 'poured') throw new Error(`expected pour at ${cell}, got ${r.result.kind}`);
  return { state: r.state, result: r.result };
}

// ---------- rules ----------

describe('isExposed', () => {
  it('top-row block is exposed', () => {
    const g = gridFromString('0' + '.'.repeat(N - 1));
    expect(isExposed(g, 0)).toBe(true);
  });

  it('block under another block is not exposed', () => {
    const g = grid('1.......', '0.......');
    expect(isExposed(g, at(8, 0))).toBe(true);
    expect(isExposed(g, at(9, 0))).toBe(false);
  });

  it('block under an empty cell is exposed', () => {
    const g = grid('0.......');
    expect(isExposed(g, at(9, 0))).toBe(true);
  });

  it('empty cell is not exposed', () => {
    expect(isExposed(grid('0.......'), at(9, 1))).toBe(false);
  });
});

describe('getGroup', () => {
  it('returns null for a buried block', () => {
    expect(getGroup(grid('1.......', '0.......'), at(9, 0))).toBeNull();
  });

  it('includes a neighbour whose cell above is empty or in the group', () => {
    // (8,0) tapped. (9,0): above is in group. (9,1): above is empty.
    const g = grid('0.......', '00......');
    expect(new Set(getGroup(g, at(8, 0)))).toEqual(new Set([at(8, 0), at(9, 0), at(9, 1)]));
  });

  it('excludes a neighbour whose cell above is another color', () => {
    // (9,1) sits under a 1, so it can't join even though it touches the group.
    const g = grid('01......', '00......');
    expect(new Set(getGroup(g, at(8, 0)))).toEqual(new Set([at(8, 0), at(9, 0)]));
  });

  it('U shape: the pocket block under another color is NOT included', () => {
    // 0 . 0
    // 0 1 0
    // 0 0 0   <- (9,1) is in the pocket under the 1
    const g = grid('0.0.....', '010.....', '000.....');
    const left = new Set(getGroup(g, at(7, 0)));
    expect(left).toEqual(new Set([at(7, 0), at(8, 0), at(9, 0)]));
    expect(left.has(at(9, 1))).toBe(false);
    // The right arm is a separate group for the same reason.
    expect(new Set(getGroup(g, at(7, 2)))).toEqual(new Set([at(7, 2), at(8, 2), at(9, 2)]));
  });

  it('grows through chains: a block joins once the block above it has joined', () => {
    // Tap (7,1). (8,1) joins from above; then (8,0)'s above (7,0) is empty so it joins;
    // (9,0) joins because (8,0) is now in the group.
    const g = grid('.0......', '00......', '0.......');
    expect(new Set(getGroup(g, at(7, 1)))).toEqual(new Set([at(7, 1), at(8, 1), at(8, 0), at(9, 0)]));
  });

  it('getGroupAt matches getGroup and puts the tapped cell first', () => {
    const g = grid('0.......', '00......');
    const s = createGame(level(g));
    expect(getGroupAt(s, at(8, 0))![0]).toBe(at(8, 0));
    expect(getGroupAt(s, at(9, 0))).toBeNull();
  });
});

// ---------- pour / tap ----------

describe('pour', () => {
  it('fills the same-color bucket first, then an empty one', () => {
    const g = grid('0000....');
    const p = pour(g, [{ color: -1, fill: 0 }, { color: 0, fill: 6 }], getGroup(g, at(9, 0))!);
    expect(p.plan).toEqual([1, 1, 0, 0]);
    expect(p.buckets).toEqual([{ color: 0, fill: 2 }, { color: 0, fill: 8 }]);
    expect(p.completed).toEqual([1]);
    expect(p.grid.every((x) => x === -1)).toBe(true);
  });

  it('partial pour takes the topmost cells first; the rest stays', () => {
    // Column of 5 zeros at col 0 (rows 5..9); only 3 fit.
    const g = grid('0.......', '0.......', '0.......', '0.......', '0.......');
    const s = gameWith(g, [{ color: 0, fill: 5 }, { color: 1, fill: 1 }]);
    const { state, result } = tapOk(s, at(5, 0));
    expect(result.cells).toEqual([at(5, 0), at(6, 0), at(7, 0)]);
    expect(result.plan).toEqual([0, 0, 0]);
    expect(result.partial).toBe(true);
    expect(state.grid[at(8, 0)]).toBe(0);
    expect(state.grid[at(9, 0)]).toBe(0);
    expect(state.grid[at(7, 0)]).toBe(-1);
  });

  it('does not mutate the input state', () => {
    const s = createGame(level(grid('0000....')));
    const before = structuredClone(s);
    tap(s, at(9, 0));
    expect(s).toEqual(before);
  });
});

describe('tap', () => {
  it('reports notExposed for buried and empty cells', () => {
    const s = createGame(level(grid('1.......', '0.......')));
    expect(tap(s, at(9, 0)).result).toEqual({ kind: 'notExposed' });
    expect(tap(s, at(9, 5)).result).toEqual({ kind: 'notExposed' });
    expect(tap(s, at(9, 0)).state).toBe(s);
  });

  it('clears a full bucket and reports it in completedBuckets', () => {
    const s = gameWith(grid('0000....'), [{ color: -1, fill: 0 }, { color: 0, fill: 4 }]);
    const { state, result } = tapOk(s, at(9, 0));
    expect(result.completedBuckets).toEqual([1]);
    expect(state.buckets[1]).toEqual({ color: -1, fill: 0 });
    expect(state.buckets[0]).toEqual({ color: -1, fill: 0 });
    expect(lastMoveCompletedCount(state)).toBe(1);
  });

  it('noRoom when every bucket holds another color; state unchanged', () => {
    const s = gameWith(grid('0.......', '1.......', '2.......'), [
      { color: 1, fill: 2 },
      { color: 2, fill: 3 },
    ]);
    const r = tap(s, at(7, 0));
    expect(r.result).toEqual({ kind: 'noRoom', color: 0 });
    expect(r.state).toBe(s);
  });

  it('a pour that fills exactly CAP across two buckets', () => {
    const s = gameWith(grid('00000000'), [{ color: 0, fill: 5 }, { color: -1, fill: 0 }]);
    const { state, result } = tapOk(s, at(9, 0));
    expect(result.plan).toEqual([0, 0, 0, 1, 1, 1, 1, 1]);
    expect(result.completedBuckets).toEqual([0]);
    expect(state.buckets).toEqual([{ color: -1, fill: 0 }, { color: 0, fill: 5 }]);
  });
});

// ---------- status ----------

describe('status', () => {
  // col 0 from top: 2, 1, 0. Two taps fill both buckets with 2 and 1; 0 has nowhere to go.
  const stuckGrid = grid('2.......', '1.......', '0.......');

  function playToStuck() {
    let s = createGame(level(stuckGrid));
    s = tapOk(s, at(7, 0)).state;
    expect(s.status).toBe('playing');
    s = tapOk(s, at(8, 0)).state;
    return s;
  }

  it('detects stuck when no exposed block can go anywhere', () => {
    const s = playToStuck();
    expect(s.status).toBe('stuck');
    expect(exposedCells(s)).toEqual([at(9, 0)]);
    expect(tap(s, at(9, 0)).result).toEqual({ kind: 'notExposed' }); // no moves once over
  });

  it('addSlot un-sticks a stuck game', () => {
    const s = addSlot(playToStuck());
    expect(s.slots).toBe(3);
    expect(s.buckets).toHaveLength(3);
    expect(s.status).toBe('playing');
    expect(tapOk(s, at(9, 0)).state.status).toBe('won');
  });

  it('addSlot stops at MAX_SLOTS', () => {
    let s = createGame(level(stuckGrid));
    for (let i = 0; i < 5; i++) s = addSlot(s);
    expect(s.slots).toBe(4);
    expect(s.buckets).toHaveLength(4);
  });

  it('dumpFullestBucket un-sticks a game at max slots', () => {
    // 4 slots all holding other colors, only color 0 exposed.
    const s = gameWith(grid('0.......'), [
      { color: 1, fill: 2 },
      { color: 2, fill: 5 },
      { color: 3, fill: 1 },
      { color: 4, fill: 3 },
    ]);
    const stuck = { ...s, status: 'stuck' as const };
    const r = dumpFullestBucket(stuck);
    expect(r.bucket).toBe(1);
    expect(r.state.buckets[1]).toEqual({ color: -1, fill: 0 });
    expect(r.state.buckets[0]).toBe(s.buckets[0]);
    expect(r.state.status).toBe('playing');
    const empty = createGame(level(grid('0.......')));
    expect(dumpFullestBucket(empty)).toEqual({ state: empty, bucket: -1 });
  });

  it('won when the tank is empty', () => {
    const { state, result } = tapOk(createGame(level(grid('33333333'))), at(9, 0));
    expect(state.status).toBe('won');
    expect(result.completedBuckets).toEqual([0]);
  });
});

// ---------- undo ----------

describe('undo', () => {
  it('restores grid, buckets and status exactly (deep equal)', () => {
    const s0 = createGame(level(grid('0.......', '1.......', '0.......')));
    const s1 = tapOk(s0, at(7, 0)).state;
    const s2 = tapOk(s1, at(8, 0)).state;
    expect(canUndo(s2)).toBe(true);
    expect(undo(s2)).toEqual(s1);
    expect(undo(undo(s2))).toEqual(s0);
    expect(canUndo(s0)).toBe(false);
    expect(undo(s0)).toBe(s0);
  });

  it('undoes out of a stuck state and restores the completed bucket', () => {
    const g = grid('2.......', '1.......', '0.......');
    const s1 = tapOk(createGame(level(g)), at(7, 0)).state;
    const stuck = tapOk(s1, at(8, 0)).state;
    expect(stuck.status).toBe('stuck');
    const back = undo(stuck);
    expect(back).toEqual(s1);
    expect(back.status).toBe('playing');

    const s = gameWith(grid('0000....'), [{ color: 0, fill: 4 }, { color: -1, fill: 0 }]);
    const done = tapOk(s, at(9, 0)).state;
    expect(undo(done)).toEqual(s);
  });

  it('keeps bucket slots bought after the undone move', () => {
    const s0 = createGame(level(grid('0.......', '1.......')));
    const s1 = addSlot(tapOk(s0, at(8, 0)).state);
    const back = undo(s1);
    expect(back.slots).toBe(3);
    expect(back.buckets).toEqual([...s0.buckets, { color: -1, fill: 0 }]);
    expect(back.grid).toEqual(s0.grid);
  });
});

// ---------- levels / solver / generator ----------

describe('level files', () => {
  it('there are levels, ordered by id', () => {
    expect(LEVELS.length).toBeGreaterThanOrEqual(5);
    LEVELS.forEach((l, i) => expect(l.id).toBe(i + 1));
    expect(getLevel(1)).toBe(LEVELS[0]);
  });

  it('every level is well-formed', () => {
    for (const l of LEVELS) {
      expect(l.grid).toHaveLength(l.cols * l.rows);
      for (const n of colorCounts(l.grid, l.colors)) expect(n % CAP).toBe(0);
      expect(serializeLevel(l)).toEqual(serializeLevel(parseLevel(serializeLevel(l))));
      expect(gridToString(l.grid)).toHaveLength(l.cols * l.rows);
    }
  });

  it('solver solves every level with its starting slots', () => {
    for (const l of LEVELS) expect(solve(l.grid, l.slots, 500_000, undefined, l.cols).solved, `level ${l.id}`).toBe(true);
  });

  it('solver can start from mid-game buckets (hint)', () => {
    // Only a 1 is exposed and both buckets hold 0s: stuck from here, although the
    // same grid is solvable from empty buckets.
    const g = grid('1.......', '0.......');
    const full: Bucket[] = [{ color: 0, fill: 3 }, { color: 0, fill: 2 }];
    expect(solve(g, 2).solved).toBe(true);
    expect(solve(g, 2, 1000, full).solved).toBe(false);
    const oneFree: Bucket[] = [{ color: 0, fill: 3 }, { color: -1, fill: 0 }];
    const sol = solve(g, 2, 1000, oneFree);
    expect(sol.solved).toBe(true);
    expect(sol.path![0]).toBe(at(8, 0));
  });

  it('pictures rotate flower, cat, sailboat', () => {
    expect(LEVELS.slice(0, 4).map((l) => l.picture)).toEqual(['flower', 'cat', 'sailboat', 'flower']);
  });

  it('parseLevel rejects bad data', () => {
    const ok = serializeLevel(LEVELS[0]);
    expect(() => parseLevel({ ...ok, grid: ok.grid.slice(1) })).toThrow();
    expect(() => parseLevel({ ...ok, grid: '1' + ok.grid.slice(1) })).toThrow(/multiple of 8/);
    expect(() => parseLevel({ ...ok, slots: 9 })).toThrow();
  });
});

describe('generator', () => {
  it('same seed → same grid', () => {
    for (const difficulty of ['tutorial', 'easy', 'think'] as const) {
      expect(generateLevel(42, { difficulty }).grid).toEqual(generateLevel(42, { difficulty }).grid);
    }
    expect(generateLevel(1).grid).not.toEqual(generateLevel(2).grid);
  });

  it('30 random seeds → every level is solvable with 2 slots', () => {
    for (let i = 0; i < 30; i++) {
      const seed = 1000 + i * 7919;
      const gen = generateLevel(seed, { difficulty: i % 3 === 0 ? 'easy' : 'think' });
      expect(gen.grid).toHaveLength(N);
      for (const n of colorCounts(gen.grid, 5)) expect(n % CAP).toBe(0);
      expect(solve(gen.grid, 2, 500_000).solved, `seed ${seed}`).toBe(true);
    }
  }, 60_000);
});

describe('full playthrough', () => {
  it("follows the solver's path on level 3 with tap() and wins", () => {
    const lv = getLevel(3)!;
    const sol = solve(lv.grid, lv.slots, undefined, undefined, lv.cols);
    expect(sol.solved).toBe(true);

    let s = createGame(lv);
    let bucketsDone = 0;
    for (const cell of sol.path!) {
      expect(s.status).toBe('playing');
      const r = tapOk(s, cell);
      bucketsDone += r.result.completedBuckets.length;
      s = r.state;
    }
    expect(s.status).toBe('won');
    expect(s.grid.every((x) => x === -1)).toBe(true);
    expect(bucketsDone).toBe(lv.grid.length / CAP);
    expect(s.movesMade).toBe(sol.path!.length);
  });
});
