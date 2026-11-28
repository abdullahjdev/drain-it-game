// All authored levels live in one bundle, src/levels/levels.json, written by
// `npx tsx scripts/generate-levels.ts` (then run scripts/validate-levels.ts).
// Past the last authored level the game is endless (engine/endless.ts).
import { endlessSource, transformLevel } from '../engine';
import { parseLevel } from '../engine/level';
import type { Level, LevelFile } from '../engine/types';

import levelsJson from './levels.json';

export const LEVEL_FILES = levelsJson as LevelFile[];
/** Levels in the bundle (1 … LEVEL_COUNT); every id above that is endless. */
export const LEVEL_COUNT = LEVEL_FILES.length;

// Parsed on first use (300 levels × 120 cells is cheap, but there's no need at startup).
const parsed = new Map<number, Level>();

function authored(id: number): Level | undefined {
  const cached = parsed.get(id);
  if (cached) return cached;
  const file = LEVEL_FILES[id - 1];
  if (!file || file.id !== id) return undefined;
  const level = parseLevel(file);
  parsed.set(id, level);
  return level;
}

/**
 * Any level id ≥ 1. 1 … LEVEL_COUNT come from the bundle; after that, levels
 * ENDLESS_FROM … LEVEL_COUNT replay in a loop, mirrored / recolored per id.
 * The player just sees "Level 347".
 */
export function getLevel(id: number): Level | undefined {
  if (!Number.isInteger(id) || id < 1) return undefined;
  if (id <= LEVEL_COUNT) return authored(id);
  const base = authored(endlessSource(id));
  return base && transformLevel(base, id);
}
