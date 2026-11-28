/**
 * Board layout, computed from the grid size (cols x rows), so 6x8, 8x10, 8x12
 * and 10x12 tanks all fit. Pure functions (unit-tested); all coordinates are in
 * the board canvas' space (= the game screen root).
 */

export type Rect = { x: number; y: number; w: number; h: number };
export type Pt = { x: number; y: number };

export type TankGeo = {
  cols: number;
  rows: number;
  cell: number;
  /** Outer glass frame: (cols+1) x (rows+1) cells. */
  frame: Rect;
  /** The window the blocks sit in, inset half a cell inside the frame. */
  window: Rect;
};

/** Fit the tank into `area`, centered, with integer cell size. */
export function tankGeometry(area: Rect, cols: number, rows: number): TankGeo {
  const cell = Math.max(8, Math.floor(Math.min(area.w / (cols + 1), area.h / (rows + 1))));
  const fw = cell * (cols + 1);
  const fh = cell * (rows + 1);
  const fx = area.x + (area.w - fw) / 2;
  const fy = area.y + (area.h - fh) / 2;
  return {
    cols,
    rows,
    cell,
    frame: { x: fx, y: fy, w: fw, h: fh },
    window: { x: fx + cell / 2, y: fy + cell / 2, w: cell * cols, h: cell * rows },
  };
}

export function cellCenter(g: TankGeo, i: number): Pt {
  'worklet';
  return {
    x: g.window.x + ((i % g.cols) + 0.5) * g.cell,
    y: g.window.y + (Math.floor(i / g.cols) + 0.5) * g.cell,
  };
}

/** Cell index under a point relative to the window's top-left, or -1 outside. */
export function cellAtWindowPoint(g: TankGeo, x: number, y: number): number {
  const c = Math.floor(x / g.cell);
  const r = Math.floor(y / g.cell);
  if (c < 0 || c >= g.cols || r < 0 || r >= g.rows) return -1;
  return r * g.cols + c;
}

export const SLOTS = 4;
/** Gap between the row top and the buckets (matches the old row padding). */
export const BUCKET_ROW_PAD = 6;

export type BucketGeo = {
  size: number;
  pip: number;
  /** Top of every bucket sprite. */
  top: number;
  /** Center x of each slot. */
  centers: number[];
};

export function pipSize(bucketSize: number) {
  return Math.max(5, Math.min(8, bucketSize / 11));
}

/** Height the bucket row needs: padding + bucket + pips. */
export function bucketRowHeight(bucketSize: number) {
  return BUCKET_ROW_PAD + bucketSize + 2 + pipSize(bucketSize);
}

/** Slots spaced like `justify-content: space-around` across the row. */
export function bucketGeometry(row: Rect, size: number): BucketGeo {
  return {
    size,
    pip: pipSize(size),
    top: row.y + BUCKET_ROW_PAD,
    centers: Array.from({ length: SLOTS }, (_, i) => row.x + (row.w / SLOTS) * (i + 0.5)),
  };
}

/** Where drops enter a bucket. */
export function bucketMouth(b: BucketGeo, i: number): Pt {
  'worklet';
  return { x: b.centers[i], y: b.top + b.size * 0.45 };
}

// ---------------------------------------------------------------- controls vs cells

/** Cells never get smaller than this (tappable on an iPhone SE, 10x12). */
export const MIN_CELL = 30;
export const BOOSTER_ROW_H = 62;
export const MIN_BOOSTER_ROW_H = 50;
export const MIN_BUCKET = 46;

/**
 * Sizes for the booster row and buckets so the tank's cells stay ≥ MIN_CELL:
 * the controls shrink first (booster row, then buckets), cells last.
 * `freeH` = height shared by tank area + booster row + bucket row (whatever
 * they measure now plus the controls' current heights), `tankW` = tank area width.
 */
export function fitControls(freeH: number, tankW: number, cols: number, rows: number, bucket: number): { booster: number; bucket: number } {
  const cellByWidth = Math.floor(tankW / (cols + 1));
  const need = (rows + 1) * Math.min(cellByWidth, MIN_CELL);
  let deficit = need - (freeH - BOOSTER_ROW_H - bucketRowHeight(bucket));
  if (deficit <= 0) return { booster: BOOSTER_ROW_H, bucket };
  const booster = Math.max(MIN_BOOSTER_ROW_H, BOOSTER_ROW_H - deficit);
  deficit -= BOOSTER_ROW_H - booster;
  let b = bucket;
  while (deficit > 0 && b > MIN_BUCKET) {
    b--;
    deficit = need - (freeH - booster - bucketRowHeight(b));
  }
  return { booster, bucket: b };
}
