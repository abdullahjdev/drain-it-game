import { MAX_HISTORY, MAX_SLOTS } from './constants';
import {
  clearFull,
  emptyBuckets,
  exposedCells as exposedIn,
  getGroup,
  isEmpty,
  legalMoves,
  pour,
  roomFor,
} from './rules';
import type { Bucket, Color, GameState, GameStatus, Grid, HistoryEntry, Level, MoveResult } from './types';

function statusOf(grid: Grid, buckets: readonly Bucket[], cols: number): GameStatus {
  if (isEmpty(grid)) return 'won';
  if (legalMoves(grid, buckets, cols).length === 0) return 'stuck';
  return 'playing';
}

export function createGame(level: Level): GameState {
  const grid = level.grid.slice();
  const buckets = emptyBuckets(level.slots);
  return {
    cols: level.cols,
    grid,
    buckets,
    slots: level.slots,
    history: [],
    movesMade: 0,
    status: statusOf(grid, buckets, level.cols),
  };
}

/** The group a tap on this cell would scoop (for highlighting), or null if the cell isn't exposed. */
export function getGroupAt(state: GameState, cellIndex: number): number[] | null {
  return getGroup(state.grid, cellIndex, state.cols);
}

/**
 * Tap a cell. Returns the next state and what happened. The state is unchanged
 * unless result.kind === 'poured'. Moves are only accepted while 'playing'.
 */
export function tap(state: GameState, cellIndex: number): { state: GameState; result: MoveResult } {
  const group = state.status === 'playing' ? getGroup(state.grid, cellIndex, state.cols) : null;
  if (!group) return { state, result: { kind: 'notExposed' } };

  const color = state.grid[cellIndex] as Color;
  if (roomFor(state.buckets, color) === 0) return { state, result: { kind: 'noRoom', color } };

  const p = pour(state.grid, state.buckets, group);
  const buckets = clearFull(p.buckets);
  const entry: HistoryEntry = {
    grid: state.grid,
    buckets: state.buckets,
    status: state.status,
    movesMade: state.movesMade,
    completedCount: p.completed.length,
  };
  const history = [...state.history, entry];
  if (history.length > MAX_HISTORY) history.shift();

  return {
    state: {
      cols: state.cols,
      grid: p.grid,
      buckets,
      slots: state.slots,
      history,
      movesMade: state.movesMade + 1,
      status: statusOf(p.grid, buckets, state.cols),
    },
    result: {
      kind: 'poured',
      color,
      cells: p.poured,
      plan: p.plan,
      completedBuckets: p.completed,
      partial: p.poured.length < group.length,
    },
  };
}

export function canUndo(state: GameState): boolean {
  return state.history.length > 0;
}

/**
 * Coins the last move earned (buckets completed), so the UI can take them back
 * when undoing. 0 if there is nothing to undo.
 */
export function lastMoveCompletedCount(state: GameState): number {
  return state.history.at(-1)?.completedCount ?? 0;
}

/**
 * Go back one move: restores grid, buckets and status. Bucket slots bought
 * since that move are kept (as empty buckets), like the prototype.
 * Timer and coins are the UI's job.
 */
export function undo(state: GameState): GameState {
  const prev = state.history.at(-1);
  if (!prev) return state;
  const buckets = prev.buckets.slice();
  const added = state.slots - buckets.length;
  if (added > 0) buckets.push(...emptyBuckets(added));
  return {
    cols: state.cols,
    grid: prev.grid,
    buckets,
    slots: state.slots,
    history: state.history.slice(0, -1),
    movesMade: prev.movesMade,
    // A bought slot can only add room, so a restored 'playing' stays valid;
    // re-check in case the restored state was saved as 'stuck'.
    status: added > 0 ? statusOf(prev.grid, buckets, state.cols) : prev.status,
  };
}

/** Add one empty bucket (the +Bucket booster). No-op at MAX_SLOTS. Can un-stick a stuck game. */
export function addSlot(state: GameState): GameState {
  if (state.slots >= MAX_SLOTS) return state;
  const buckets = [...state.buckets, ...emptyBuckets(1)];
  return {
    ...state,
    buckets,
    slots: state.slots + 1,
    status: state.status === 'won' ? 'won' : statusOf(state.grid, buckets, state.cols),
  };
}

/**
 * "Continue" when stuck with every slot already unlocked (prototype rule):
 * pour away the fullest bucket so play can go on. Returns the index emptied,
 * or -1 if every bucket was already empty. Not undoable (history is kept as is).
 */
export function dumpFullestBucket(state: GameState): { state: GameState; bucket: number } {
  let bi = -1;
  state.buckets.forEach((b, i) => {
    if (b.fill > 0 && (bi < 0 || b.fill > state.buckets[bi].fill)) bi = i;
  });
  if (bi < 0) return { state, bucket: -1 };
  const buckets = state.buckets.map((b, i) => (i === bi ? { color: -1 as const, fill: 0 } : b));
  return {
    state: { ...state, buckets, status: state.status === 'won' ? 'won' : statusOf(state.grid, buckets, state.cols) },
    bucket: bi,
  };
}

/** Cells the player could tap right now (column tops), regardless of bucket room. */
export function exposedCells(state: GameState): number[] {
  return exposedIn(state.grid, state.cols);
}
