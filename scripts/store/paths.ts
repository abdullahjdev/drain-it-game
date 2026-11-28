/** Prints the solver's winning taps for the levels the screenshot script plays. */
import { solve } from '../../src/engine/solver';
import { getLevel } from '../../src/levels';

const out: Record<number, { cols: number; rows: number; path: number[] | null }> = {};
for (const id of process.argv.slice(2).map(Number)) {
  const l = getLevel(id)!;
  out[id] = { cols: l.cols, rows: l.rows, path: solve(l.grid, l.slots, 200_000, undefined, l.cols).path };
}
console.log(JSON.stringify(out));
