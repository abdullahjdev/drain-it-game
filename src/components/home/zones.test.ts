import { describe, expect, it } from 'vitest';

import { zoneBlend, zoneSign } from './zones';

describe('home zones', () => {
  it('meadow, ocean, sunset by level', () => {
    expect(zoneBlend(1)).toBe(0);
    expect(zoneBlend(15)).toBe(0);
    expect(zoneBlend(30)).toBe(1);
    expect(zoneBlend(80)).toBe(2);
    expect(zoneBlend(400)).toBe(2);
  });

  it('blends across the borders', () => {
    expect(zoneBlend(20.5)).toBeCloseTo(0.5);
    expect(zoneBlend(50.5)).toBeCloseTo(1.5);
    expect(zoneBlend(19.5)).toBeGreaterThan(0);
    expect(zoneBlend(19.5)).toBeLessThan(0.5);
  });

  it('signposts at the first level of each zone', () => {
    expect([1, 2, 21, 51, 101].map(zoneSign)).toEqual(['Sunny Meadow', null, 'Coral Bay', 'Sunset Shore', null]);
  });
});
