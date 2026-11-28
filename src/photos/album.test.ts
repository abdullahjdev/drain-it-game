import { describe, expect, it } from 'vitest';

import { albumEntries } from './album';
import type { Photo } from './manifest';

const photos = Array.from({ length: 4 }, (_, i) => ({ id: `p${i + 1}` }) as Photo);

describe('album', () => {
  it('reveals the photo of every won level, including endless levels that wrap around', () => {
    const e = albumEntries(photos, { 1: 3, 2: 0, 7: 1 });
    expect(e.map((x) => x.revealed)).toEqual([true, false, true, false]);
    expect(e.map((x) => x.level)).toEqual([1, 2, 3, 4]);
  });

  it('a fresh player has nothing revealed', () => {
    expect(albumEntries(photos, {}).some((x) => x.revealed)).toBe(false);
  });
});
