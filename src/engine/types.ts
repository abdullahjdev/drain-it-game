/** Color index. Same order as WATER_COLORS in src/theme: pink, yellow, green, blue, purple, orange, teal. */
export type Color = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** A tank cell: a color, or -1 for empty. */
export type Cell = Color | -1;

/**
 * Tank contents, row by row from the top: index = row * cols + col.
 * So a smaller index is higher in the tank.
 */
export type Grid = readonly Cell[];

export type Bucket = {
  /** -1 while the bucket is empty. */
  readonly color: Color | -1;
  readonly fill: number;
};

export type PictureName = 'flower' | 'cat' | 'sailboat';

/** On-disk level format (one entry of src/levels/levels.json). */
export type LevelFile = {
  id: number;
  cols: number;
  rows: number;
  /** Number of colors used (0 … colors-1). */
  colors: number;
  /** cols * rows chars, row by row; '.' = empty, '0'-'6' = colors. */
  grid: string;
  slots: number;
  time: number;
  /** Difficulty tier (1-5, see scripts/generate-levels.ts). */
  tier: number;
  hard?: boolean;
  /** Easier "breather" level (5th of each block of 5). */
  breather?: boolean;
};

/** Parsed level, ready for createGame(). */
export type Level = {
  readonly id: number;
  readonly cols: number;
  readonly rows: number;
  readonly colors: number;
  readonly grid: Grid;
  readonly slots: number;
  readonly time: number;
  readonly tier: number;
  readonly hard: boolean;
  readonly breather: boolean;
  /** Pixel-art fallback picture (the photo is picked by level id). */
  readonly picture: PictureName;
};

export type GameStatus = 'playing' | 'won' | 'stuck';

/** What undo() needs to go back one move. */
export type HistoryEntry = {
  readonly grid: Grid;
  readonly buckets: readonly Bucket[];
  readonly status: GameStatus;
  readonly movesMade: number;
  /** Buckets completed by the move this entry undoes (so the UI can refund coins). */
  readonly completedCount: number;
};

export type GameState = {
  /** Tank width (rows = grid.length / cols). */
  readonly cols: number;
  readonly grid: Grid;
  /** One per slot; length === slots. */
  readonly buckets: readonly Bucket[];
  readonly slots: number;
  /** Most recent last; capped at MAX_HISTORY. */
  readonly history: readonly HistoryEntry[];
  readonly movesMade: number;
  readonly status: GameStatus;
};

export type MoveResult =
  | { kind: 'notExposed' }
  | { kind: 'noRoom'; color: Color }
  | {
      kind: 'poured';
      color: Color;
      /** Cells that left the tank, in pour order (topmost first). */
      cells: number[];
      /** Bucket index for each entry in `cells`. */
      plan: number[];
      /** Buckets that reached CAP on this move. They are already emptied in the returned state. */
      completedBuckets: number[];
      /** True if part of the group stayed in the tank for lack of room. */
      partial: boolean;
    };

export type SolveResult = {
  /** true = solved, false = proven unsolvable, null = gave up at the node limit. */
  solved: boolean | null;
  /** Cell to tap for each move (the top cell of the scooped group), or null if not solved. */
  path: number[] | null;
  nodes: number;
};
