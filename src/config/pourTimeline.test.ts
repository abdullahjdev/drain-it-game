import { describe, expect, it } from 'vitest';

import { coinsSoundFile, pourSoundFile, pourTimeline, POUR_SEQ_MAX_DROPS } from './pourTimeline';
import { TUNING } from './tuning';

describe('pourTimeline', () => {
  it('matches the pour animation (speed 1)', () => {
    expect(TUNING.animationSpeed).toBe(1);
    const tl = pourTimeline(8, 1);
    // tap → highlight 120 → launch; drop j leaves 60 + 35j later, flies 430.
    expect(tl.landAt(0)).toBe(120 + 60 + 430);
    expect(tl.landAt(7)).toBe(120 + 60 + 7 * 35 + 430);
    expect(tl.bloopAt(3)).toBe(tl.landAt(3) - TUNING.soundLeadMs);
    // Completion 40 ms after the last drop, next bucket 140 ms later.
    expect(tl.completeAt(0)).toBe(tl.landAt(7) + 40);
    expect(tl.completeAt(1)).toBe(tl.completeAt(0) + 140);
    expect(tl.highlight + tl.settle).toBe(tl.completeAt(0));
  });

  it('caps the bloop pitch', () => {
    const tl = pourTimeline(12, 0);
    expect([0, 6, 7, 11].map(tl.bloopStep)).toEqual([0, 6, 7, 7]);
  });
});

describe('sound files', () => {
  it('picks one pre-rendered file per pour', () => {
    expect(pourSoundFile(1, 0)).toBe('pour_1_c0');
    expect(pourSoundFile(8, 1)).toBe('pour_8_c1');
    expect(pourSoundFile(POUR_SEQ_MAX_DROPS + 9, 4)).toBe(`pour_${POUR_SEQ_MAX_DROPS}_c2`);
  });

  it('clinks every other flying coin', () => {
    expect(coinsSoundFile(1)).toBe('coins_1');
    expect(coinsSoundFile(4)).toBe('coins_2');
    expect(coinsSoundFile(9)).toBe('coins_5');
    expect(coinsSoundFile(16)).toBe('coins_8');
  });
});
