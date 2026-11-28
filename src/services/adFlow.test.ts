import { describe, expect, it } from 'vitest';

import {
  adFlowStep,
  adsAllowed,
  INITIAL_AD_FLOW,
  MAX_ATT_TRIES,
  type AdFlowEffect,
  type AdFlowEvent,
  type AdFlowState,
  type AttStatus,
} from './adFlow';

/** Runs events in order; every pending settle timer fires as a 'settled' event when `fireTimers`. */
function run(events: (AdFlowEvent | 'timers')[], from: AdFlowState = INITIAL_AD_FLOW) {
  let s = from;
  const log: AdFlowEffect['type'][] = [];
  let timers: number[] = [];
  const apply = (e: AdFlowEvent) => {
    const out = adFlowStep(s, e);
    s = out.state;
    for (const fx of out.effects) {
      log.push(fx.type);
      if (fx.type === 'settleTimer') timers.push(fx.id);
    }
  };
  for (const e of events) {
    if (e === 'timers') {
      const due = timers;
      timers = [];
      due.forEach((id) => apply({ type: 'settled', id }));
    } else apply(e);
  }
  return { s, log };
}

const att = (status: AttStatus): AdFlowEvent => ({ type: 'attRead', status });
const result = (status: AttStatus): AdFlowEvent => ({ type: 'attResult', status });
const active: AdFlowEvent = { type: 'appState', active: true };
const inactive: AdFlowEvent = { type: 'appState', active: false };
const shown: AdFlowEvent = { type: 'shown' };
const consentDone: AdFlowEvent = { type: 'consentDone' };

describe('ad startup flow, ATT undetermined', () => {
  it('asks consent, then ATT, and only then initializes ads', () => {
    const { s, log } = run([att('undetermined'), active, shown, 'timers', consentDone, result('denied')]);
    expect(log).toEqual(['settleTimer', 'consent', 'requestAtt', 'openGameGate', 'initAds']);
    expect(s.step).toBe('answered');
    expect(adsAllowed(s)).toBe(true);
  });

  it('nothing ad-related under the loader, and the game gate stays closed', () => {
    const { s, log } = run([att('undetermined'), active, 'timers']);
    expect(log).toEqual([]);
    expect(adsAllowed(s)).toBe(false);
    expect(s.gameGateOpen).toBe(false);
  });

  it('waits for the app to be active after the reveal', () => {
    const r = run([att('undetermined'), inactive, shown, 'timers']);
    expect(r.log).toEqual([]);
    const r2 = run([active, 'timers'], r.s);
    expect(r2.log).toEqual(['settleTimer', 'consent']);
  });

  it('going inactive while settling cancels the stale timer, asks after the next activation', () => {
    const { log } = run([att('undetermined'), active, shown, inactive, 'timers', active, 'timers']);
    expect(log).toEqual(['settleTimer', 'settleTimer', 'consent']);
  });

  it('ignores the inactive state the ATT alert itself causes', () => {
    const { s, log } = run([att('undetermined'), active, shown, 'timers', consentDone, inactive, result('granted'), active]);
    expect(log).toEqual(['settleTimer', 'consent', 'requestAtt', 'openGameGate', 'initAds']);
    expect(s.att).toBe('granted');
  });

  it('consent form finishing while the app is inactive: ATT waits for active (consent not repeated)', () => {
    const { log } = run([att('undetermined'), active, shown, 'timers', inactive, consentDone, active, 'timers', result('denied')]);
    expect(log).toEqual(['settleTimer', 'consent', 'settleTimer', 'requestAtt', 'openGameGate', 'initAds']);
  });

  it('an ignored request is retried; no ads until an answer', () => {
    const r = run([att('undetermined'), active, shown, 'timers', consentDone, result('undetermined'), 'timers']);
    expect(r.log).toEqual(['settleTimer', 'consent', 'requestAtt', 'settleTimer', 'requestAtt']);
    expect(r.s.gameGateOpen).toBe(false);
    // Ignored MAX_ATT_TRIES times: the game goes on, ads stay off, next try after a reactivation.
    const r2 = run([result('undetermined'), 'timers'], r.s);
    expect(r.s.attempts + 1).toBe(MAX_ATT_TRIES);
    expect(r2.log).toEqual(['openGameGate']);
    expect(adsAllowed(r2.s)).toBe(false);
    const r3 = run([inactive, active, 'timers', result('granted')], r2.s);
    expect(r3.log).toEqual(['settleTimer', 'requestAtt', 'initAds']);
    expect(adsAllowed(r3.s)).toBe(true);
  });

  it('the status read after the reveal still waits SETTLE_MS', () => {
    const { log } = run([active, shown, att('undetermined'), 'timers']);
    expect(log).toEqual(['settleTimer', 'consent']);
  });

  it('random event orders: never initAds before ATT is answered, and requestAtt only after consent', () => {
    const pool: (AdFlowEvent | 'timers')[] = [active, inactive, shown, 'timers', consentDone, result('undetermined'), active, 'timers'];
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    for (let i = 0; i < 2000; i++) {
      const events: (AdFlowEvent | 'timers')[] = [att('undetermined')];
      for (let k = 0; k < 14; k++) events.push(pool[Math.floor(rnd() * pool.length)]);
      const { s, log } = run(events);
      expect(log).not.toContain('initAds');
      expect(adsAllowed(s)).toBe(false);
      const firstAtt = log.indexOf('requestAtt');
      if (firstAtt >= 0) expect(log.indexOf('consent')).toBeLessThan(firstAtt);
      // Answering now (only counts while asking) is the only way ads start.
      const after = run([result('denied')], s);
      expect(after.log.includes('initAds')).toBe(s.step === 'asking');
    }
  });
});

describe('ad startup flow, ATT already decided', () => {
  it.each(['granted', 'denied', 'unavailable'] as const)('%s: existing flow, game not held', (status) => {
    const { s, log } = run([att(status), active, shown, 'timers']);
    expect(s.step).toBe('legacy');
    expect(adsAllowed(s)).toBe(true);
    expect(log).toEqual(['openGameGate']);
  });

  it('before the status is read, ads are not allowed', () => {
    expect(adsAllowed(INITIAL_AD_FLOW)).toBe(false);
  });
});
