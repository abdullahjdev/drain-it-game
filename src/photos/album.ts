import type { Photo } from './manifest';

export type AlbumEntry = {
  photo: Photo;
  /** The first level that reveals this photo (shown on locked tiles). */
  level: number;
  revealed: boolean;
};

/**
 * One entry per photo, in order. Level N shows photo (N-1) mod count, so a
 * photo is revealed once any level that uses it has been won (has stars).
 */
export function albumEntries(photos: readonly Photo[], stars: Record<number, number>): AlbumEntry[] {
  const n = photos.length;
  const revealed = new Set<number>();
  for (const [id, s] of Object.entries(stars)) if (s > 0) revealed.add((((Number(id) - 1) % n) + n) % n);
  return photos.map((photo, i) => ({ photo, level: i + 1, revealed: revealed.has(i) }));
}
