import { PHOTOS, type Photo } from './manifest';

export { PHOTOS, type Photo };

/** Level N uses photo ((N - 1) mod count). The level JSON's `picture` field is ignored. */
export function photoForLevel(levelId: number): Photo {
  const n = PHOTOS.length;
  return PHOTOS[(((levelId - 1) % n) + n) % n];
}

/** Unique photographers in manifest order, for the credits screen. */
export function photographers(): { name: string; url: string }[] {
  const seen = new Set<string>();
  const out: { name: string; url: string }[] = [];
  for (const p of PHOTOS) {
    if (seen.has(p.photographerUrl)) continue;
    seen.add(p.photographerUrl);
    out.push({ name: p.photographer, url: p.photographerUrl });
  }
  return out;
}
