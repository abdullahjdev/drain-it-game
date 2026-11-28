import { describe, expect, it } from 'vitest';

import { enqueue, INITIAL_QUEUE, pickNext, type QueueKind, type QueueState } from './popupQueue';

const ready: QueueState = { ...INITIAL_QUEUE, ready: true, consentDone: true };
const withPending = (...k: QueueKind[]) => k.reduce(enqueue, ready);

describe('popup queue', () => {
  it('shows the highest priority popup first', () => {
    expect(pickNext(withPending('review', 'daily', 'achievement')).show).toBe('achievement');
    expect(pickNext(withPending('review', 'daily')).show).toBe('daily');
  });

  it('shows at most one auto-popup per app open; the others wait for a later open', () => {
    const a = pickNext(withPending('daily', 'review'));
    expect(a.show).toBe('daily');
    expect(a.state.pending).toEqual([]);
    const closed = { ...a.state, current: null };
    expect(pickNext(closed).show).toBeNull();
    expect(enqueue(closed, 'review')).toBe(closed); // too late this open
  });

  it('moments still show after the popup, one at a time', () => {
    const a = pickNext(withPending('welcomeBack', 'daily'));
    expect(a.show).toBe('daily');
    expect(pickNext(a.state).show).toBeNull(); // daily still open
    const b = pickNext({ ...a.state, current: null });
    expect(b.show).toBe('welcomeBack');
    expect(b.state.autoShown).toBe(true);
  });

  it('a moment alone does not use up the popup', () => {
    const a = pickNext(withPending('welcomeBack'));
    expect(a.show).toBe('welcomeBack');
    expect(a.state.autoShown).toBe(false);
    const b = pickNext(enqueue({ ...a.state, current: null }, 'daily'));
    expect(b.show).toBe('daily');
  });

  it('nothing shows mid-level or before the loading screen is gone', () => {
    expect(pickNext({ ...withPending('daily'), inLevel: true }).show).toBeNull();
    expect(pickNext({ ...withPending('daily'), ready: false }).show).toBeNull();
    // …or while the ads consent / ATT prompts may still be up.
    expect(pickNext({ ...withPending('daily'), consentDone: false }).show).toBeNull();
    // Still pending, so it shows once the player is back on home.
    expect(pickNext({ ...withPending('daily'), inLevel: false }).show).toBe('daily');
  });

  it('never queues the same thing twice', () => {
    expect(withPending('daily', 'daily').pending).toEqual(['daily']);
  });
});
