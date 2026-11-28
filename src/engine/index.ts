// Public engine API. Pure TypeScript: no React / React Native / Expo imports in src/engine/.
export * from './constants';
export type * from './types';
export {
  isEmpty,
  isExposed,
  getGroup,
  roomFor,
  legalMoves,
  pour,
  clearFull,
  emptyBuckets,
  colorCounts,
} from './rules';
export {
  createGame,
  tap,
  getGroupAt,
  undo,
  canUndo,
  lastMoveCompletedCount,
  addSlot,
  dumpFullestBucket,
  exposedCells,
} from './game';
export { solve, DEFAULT_NODE_LIMIT } from './solver';
export {
  mulberry32,
  randomPlayout,
  genLayout,
  unitsLayout,
  fallbackLayout,
  generateLevel,
  colorCountsFor,
  makeLayout,
  stuckRate,
  DEFAULT_SPEC,
  DIFFICULTY_BANDS,
  type Band,
  type LayoutFamily,
  type LayoutSpec,
  type Difficulty,
  type GenerateOptions,
  type GeneratedLevel,
  type Rng,
} from './generator';
export {
  parseLevel,
  serializeLevel,
  gridFromString,
  gridToString,
  gridProblems,
  type GridShape,
  pictureForLevel,
  PICTURES,
} from './level';
export {
  TIERS,
  LAST_AUTHORED_LEVEL,
  ENDLESS_FROM,
  planLevel,
  tierFor,
  isBiggerTank,
  type Tier,
  type LevelPlan,
} from './curve';
export { endlessSource, transformFor, transformLevel, type Transform } from './endless';
