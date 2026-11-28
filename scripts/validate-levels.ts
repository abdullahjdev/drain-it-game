/**
 * Check src/levels/levels.json. Exits 1 if any level is malformed, doesn't match
 * the difficulty curve (src/engine/curve.ts), repeats another level's grid, or
 * isn't solvable with its starting slots.
 *   npx tsx scripts/validate-levels.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { CAP, START_SLOTS } from '../src/engine/constants';
import { LAST_AUTHORED_LEVEL, planLevel } from '../src/engine/curve';
import { parseLevel } from '../src/engine/level';
import { colorCounts } from '../src/engine/rules';
import { solve } from '../src/engine/solver';
import type { LevelFile } from '../src/engine/types';

// Much higher than the generator's limit: a "gave up" here should never happen.
const NODE_LIMIT = 2_000_000;

const file = join(__dirname, '..', 'src', 'levels', 'levels.json');
const levels = JSON.parse(readFileSync(file, 'utf8')) as LevelFile[];

let failed = 0;
const fail = (id: number | string, problems: string[]) => {
  failed++;
  console.error(`FAIL  level ${id}\n  - ${problems.join('\n  - ')}`);
};

if (levels.length !== LAST_AUTHORED_LEVEL) fail('bundle', [`${levels.length} levels, expected ${LAST_AUTHORED_LEVEL}`]);

const grids = new Map<string, number>();
const t0 = Date.now();
let maxNodes = 0;
levels.forEach((raw, i) => {
  const problems: string[] = [];
  try {
    if (raw.id !== i + 1) problems.push(`id ${raw.id} at position ${i + 1}`);
    const level = parseLevel(raw); // length, color range, counts multiple of CAP
    colorCounts(level.grid, level.colors).forEach((n, k) => {
      if (n === 0) problems.push(`color ${k} unused (level says ${level.colors} colors)`);
      if (n % CAP !== 0) problems.push(`color ${k} has ${n} blocks`);
    });
    const plan = planLevel(level.id);
    if (level.cols !== plan.cols || level.rows !== plan.rows) problems.push(`size ${level.cols}x${level.rows}, tier ${plan.tier} expects ${plan.cols}x${plan.rows}`);
    if (level.colors !== plan.colors) problems.push(`${level.colors} colors, tier ${plan.tier} expects ${plan.colors}`);
    if (level.tier !== plan.tier) problems.push(`tier ${level.tier}, expected ${plan.tier}`);
    if (level.time !== plan.time) problems.push(`time ${level.time}, expected ${plan.time}`);
    if (level.hard !== plan.hard) problems.push(`hard flag ${level.hard}, expected ${plan.hard}`);
    if (level.breather !== plan.breather) problems.push(`breather flag ${level.breather}, expected ${plan.breather}`);
    if (level.slots !== START_SLOTS) problems.push(`starts with ${level.slots} slots (must be ${START_SLOTS})`);
    const dup = grids.get(raw.grid);
    if (dup) problems.push(`same grid as level ${dup}`);
    grids.set(raw.grid, level.id);

    const sol = solve(level.grid, level.slots, NODE_LIMIT, undefined, level.cols);
    maxNodes = Math.max(maxNodes, sol.nodes);
    if (sol.solved === false) problems.push(`UNSOLVABLE with ${level.slots} slots`);
    else if (sol.solved === null) problems.push(`solver gave up after ${sol.nodes} nodes`);
  } catch (e) {
    problems.push((e as Error).message);
  }
  if (problems.length) fail(raw.id ?? i + 1, problems);
});

if (failed) {
  console.error(`\n${failed} problem(s).`);
  process.exit(1);
}
console.log(`All ${levels.length} levels valid: solvable with ${START_SLOTS} slots, sizes/colors match the curve, no duplicate grids (${Date.now() - t0} ms, max ${maxNodes} solver nodes).`);
