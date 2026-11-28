/**
 * Endless play: past LAST_AUTHORED_LEVEL, levels replay ENDLESS_FROM … LAST in a
 * loop, each time disguised by a cheap transform that keeps it solvable:
 * a horizontal mirror and/or a permutation of its colors (both seeded by the
 * level number). The rules are symmetric left/right and color-blind, so a
 * solvable level stays solvable.
 */
import { ENDLESS_FROM, LAST_AUTHORED_LEVEL } from './curve';
import { mulberry32 } from './generator';
import { pictureForLevel } from './level';
import type { Cell, Level } from './types';

/** Which authored level an endless level id replays. */
export function endlessSource(id: number): number {
  if (id <= LAST_AUTHORED_LEVEL) return id;
  const span = LAST_AUTHORED_LEVEL - ENDLESS_FROM + 1;
  return ENDLESS_FROM + ((id - LAST_AUTHORED_LEVEL - 1) % span);
}

export type Transform = { mirror: boolean; perm: number[] };

/** Seeded by the level id; never the identity (so a loop never repeats a level exactly). */
export function transformFor(id: number, colors: number): Transform {
  const rng = mulberry32(id * 2654435761);
  let mirror = rng() < 0.5;
  const perm = Array.from({ length: colors }, (_, k) => k);
  for (let i = perm.length - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  if (!mirror && perm.every((k, i) => k === i)) mirror = true;
  return { mirror, perm };
}

export function transformLevel(base: Level, id: number, t: Transform = transformFor(id, base.colors)): Level {
  const { cols, rows } = base;
  const grid = new Array<Cell>(cols * rows);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = base.grid[r * cols + (t.mirror ? cols - 1 - c : c)];
      grid[r * cols + c] = x < 0 ? -1 : (t.perm[x] as Cell);
    }
  return { ...base, id, grid, picture: pictureForLevel(id) };
}
