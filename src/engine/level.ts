import { CAP, COLS, MAX_COLORS, MAX_SLOTS, N, NUM_COLORS, ROWS } from './constants';
import { colorCounts } from './rules';
import type { Cell, Grid, Level, LevelFile, PictureName } from './types';

export const PICTURES: readonly PictureName[] = ['flower', 'cat', 'sailboat'];

/** Pictures rotate by level: 1 flower, 2 cat, 3 sailboat, 4 flower, ... */
export function pictureForLevel(id: number): PictureName {
  return PICTURES[(((id - 1) % PICTURES.length) + PICTURES.length) % PICTURES.length];
}

export function gridToString(g: Grid): string {
  let s = '';
  for (const x of g) s += x < 0 ? '.' : String(x);
  return s;
}

/** Parse a grid string of `cells` chars ('.' = empty, '0'-'6' = colors). */
export function gridFromString(s: string, cells = N): Cell[] {
  if (s.length !== cells) throw new Error(`grid must be ${cells} chars, got ${s.length}`);
  const g: Cell[] = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '.') g.push(-1);
    else if (ch >= '0' && ch < String(MAX_COLORS)) g.push(Number(ch) as Cell);
    else throw new Error(`bad grid char '${ch}' at ${i}`);
  }
  return g;
}

export type GridShape = { cols: number; rows: number; colors: number };
const DEFAULT_SHAPE: GridShape = { cols: COLS, rows: ROWS, colors: NUM_COLORS };

/**
 * Structural problems with a grid (length, colors in range, each color count a
 * multiple of CAP; counts may differ between colors). Empty array = OK.
 * Does not check solvability.
 */
export function gridProblems(g: Grid, shape: GridShape = DEFAULT_SHAPE): string[] {
  const problems: string[] = [];
  const cells = shape.cols * shape.rows;
  if (g.length !== cells) problems.push(`grid has ${g.length} cells, expected ${cells} (${shape.cols}x${shape.rows})`);
  colorCounts(g, MAX_COLORS).forEach((n, k) => {
    if (n % CAP !== 0) problems.push(`color ${k} has ${n} blocks (not a multiple of ${CAP})`);
    if (n > 0 && k >= shape.colors) problems.push(`color ${k} used but the level has ${shape.colors} colors`);
  });
  return problems;
}

/** Parse and validate a level file. Throws on malformed data. */
export function parseLevel(file: LevelFile): Level {
  const shape = { cols: file.cols, rows: file.rows, colors: file.colors };
  if (!Number.isInteger(shape.cols) || shape.cols < 2 || !Number.isInteger(shape.rows) || shape.rows < 2)
    throw new Error(`level ${file.id}: bad size ${shape.cols}x${shape.rows}`);
  if (!Number.isInteger(shape.colors) || shape.colors < 1 || shape.colors > MAX_COLORS)
    throw new Error(`level ${file.id}: bad colors ${shape.colors}`);
  const grid = gridFromString(file.grid, shape.cols * shape.rows);
  const problems = gridProblems(grid, shape);
  if (problems.length) throw new Error(`level ${file.id}: ${problems.join('; ')}`);
  if (!Number.isInteger(file.slots) || file.slots < 1 || file.slots > MAX_SLOTS)
    throw new Error(`level ${file.id}: bad slots ${file.slots}`);
  if (!(file.time > 0)) throw new Error(`level ${file.id}: bad time ${file.time}`);
  return {
    id: file.id,
    cols: shape.cols,
    rows: shape.rows,
    colors: shape.colors,
    grid,
    slots: file.slots,
    time: file.time,
    tier: file.tier,
    hard: file.hard === true,
    breather: file.breather === true,
    picture: pictureForLevel(file.id),
  };
}

export function serializeLevel(level: Level): LevelFile {
  const f: LevelFile = {
    id: level.id,
    cols: level.cols,
    rows: level.rows,
    colors: level.colors,
    grid: gridToString(level.grid),
    slots: level.slots,
    time: level.time,
    tier: level.tier,
  };
  if (level.hard) f.hard = true;
  if (level.breather) f.breather = true;
  return f;
}
