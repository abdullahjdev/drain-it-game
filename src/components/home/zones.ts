/**
 * Home map zones follow the level tiers: meadow (1-20), ocean (21-50),
 * sunset (51+). Pure helpers (unit-tested); `zoneBlend` runs in a scroll worklet.
 */
export const ZONES = [
  { from: 1, name: 'Sunny Meadow' },
  { from: 21, name: 'Coral Bay' },
  { from: 51, name: 'Sunset Shore' },
] as const;

/** Levels over which one zone's background fades into the next. */
export const ZONE_BLEND_LEVELS = 3;

/** First level of a zone → its signpost name, else null. */
export function zoneSign(level: number): string | null {
  return ZONES.find((z) => z.from === level)?.name ?? null;
}

/**
 * Continuous zone index (0 = meadow … 2 = sunset) for the level at the middle
 * of the screen (fractional while scrolling), blending across zone borders.
 */
export function zoneBlend(centerLevel: number): number {
  'worklet';
  let z = 0;
  for (let i = 1; i < ZONES.length; i++) {
    const edge = ZONES[i].from - 0.5;
    const t = (centerLevel - edge) / ZONE_BLEND_LEVELS + 0.5;
    z += t < 0 ? 0 : t > 1 ? 1 : t;
  }
  return z;
}
