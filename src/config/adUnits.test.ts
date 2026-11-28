import { describe, expect, it } from 'vitest';

import { adUnitsFor, GOOGLE_TEST_UNITS, REAL_UNITS } from './adUnits';

describe('ad units', () => {
  it('real iOS units only in a production (non-dev) build', () => {
    expect(adUnitsFor('real', false, 'ios')).toEqual({ ...REAL_UNITS.ios, test: false });
  });

  it('test units everywhere else', () => {
    for (const [mode, dev] of [['test', false], ['test', true], ['real', true], [undefined, false]] as const) {
      expect(adUnitsFor(mode, dev, 'ios')).toEqual({ ...GOOGLE_TEST_UNITS.ios, test: true });
    }
  });

  it('android has no real units yet', () => {
    expect(adUnitsFor('real', false, 'android').test).toBe(true);
  });

  it('test units are Google’s sample publisher', () => {
    for (const u of [...Object.values(GOOGLE_TEST_UNITS.ios), ...Object.values(GOOGLE_TEST_UNITS.android)]) expect(u).toMatch(/^ca-app-pub-3940256099942544\//);
  });
});
