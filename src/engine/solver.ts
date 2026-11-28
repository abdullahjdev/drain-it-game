import { COLS } from './constants';
import { clearFull, emptyBuckets, isEmpty, legalMoves, pour } from './rules';
import type { Bucket, Grid, SolveResult } from './types';

export const DEFAULT_NODE_LIMIT = 20000;

function stateKey(g: Grid, b: readonly Bucket[]): string {
  let s = '';
  for (let i = 0; i < g.length; i++) s += g[i] < 0 ? '.' : g[i];
  // Buckets are interchangeable, so sort them for the key.
  return (
    s +
    '|' +
    b
      .map((x) => (x.color < 0 ? '_' : x.color + ':' + x.fill))
      .sort()
      .join(',')
  );
}

/**
 * Depth-first search with memoization of dead states. Starts from empty
 * buckets, or from `buckets` (mid-game, e.g. for a hint). Moves are tried
 * biggest-first, with a big bonus for colors that already have a bucket (so
 * buckets get finished). `nodeLimit` bounds the work (the in-game hint uses a
 * small one so it can never freeze the UI).
 */
export function solve(
  grid: Grid,
  slots: number,
  nodeLimit = DEFAULT_NODE_LIMIT,
  buckets?: readonly Bucket[],
  cols = COLS,
): SolveResult {
  const dead = new Set<string>();
  const path: number[] = [];
  let nodes = 0;
  let aborted = false;

  function dfs(g: Grid, b: readonly Bucket[]): boolean {
    if (isEmpty(g)) return true;
    if (++nodes > nodeLimit) {
      aborted = true;
      return false;
    }
    const key = stateKey(g, b);
    if (dead.has(key)) return false;

    const ms = legalMoves(g, b, cols);
    const score = (m: number[]) => {
      const k = g[m[0]];
      let s = m.length;
      if (b.some((x) => x.color === k)) s += 100;
      return s;
    };
    ms.sort((a, c) => score(c) - score(a));

    for (const m of ms) {
      const p = pour(g, b, m);
      path.push(m[0]);
      if (dfs(p.grid, clearFull(p.buckets))) return true;
      path.pop();
      if (aborted) return false;
    }
    dead.add(key);
    return false;
  }

  const ok = dfs(grid.slice(), buckets ? clearFull(buckets) : emptyBuckets(slots));
  return { solved: ok ? true : aborted ? null : false, path: ok ? path.slice() : null, nodes };
}
