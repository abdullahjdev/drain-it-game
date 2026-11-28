/**
 * Central popup queue: popups never stack or fight.
 *
 * - At most ONE auto-popup (a popup the player didn't ask for) per app open.
 *   Priority: achievement > daily reward > anything else. Whatever loses waits
 *   for a later open (the daily also shows as a badge on the nav bar).
 * - Nothing auto-shows while the player is mid-level, before the loading
 *   screen has gone, or before the ads consent flow (GDPR form / ATT prompt,
 *   ads.startAds) has finished, so our popups never stack on those.
 * - "Moments" (non-blocking: toasts, a coin pop) don't use up the one popup, but
 *   are still sequenced: they show after the popup closes, one at a time.
 *
 * The pure rules are `pickNext`; the zustand store below holds the state for
 * this app open (not persisted).
 */
import { create } from 'zustand';

export type AutoKind =
  /** Level-up / achievement cards (highest). */
  | 'achievement'
  | 'daily'
  /** App Store rating prompt. */
  | 'review';
export type MomentKind = 'welcomeBack';
export type QueueKind = AutoKind | MomentKind;

export const PRIORITY: Record<QueueKind, number> = { achievement: 3, daily: 2, review: 1, welcomeBack: 0 };
const MOMENTS: readonly QueueKind[] = ['welcomeBack'];
export const isMoment = (k: QueueKind): k is MomentKind => MOMENTS.includes(k);

export type QueueState = {
  pending: readonly QueueKind[];
  /** What's showing now (a popup or a moment). */
  current: QueueKind | null;
  /** An auto-popup was already shown this app open. */
  autoShown: boolean;
  /** The loading screen is gone. */
  ready: boolean;
  /** The ads consent flow finished (whatever the answer). */
  consentDone: boolean;
  /** The player is in a level. */
  inLevel: boolean;
};

export const INITIAL_QUEUE: QueueState = { pending: [], current: null, autoShown: false, ready: false, consentDone: false, inLevel: false };

/**
 * What to show next, and the state after taking it. Popups that can no longer
 * show this app open (one already shown) are dropped from `pending`.
 */
export function pickNext(s: QueueState): { show: QueueKind | null; state: QueueState } {
  if (!s.ready || !s.consentDone || s.inLevel || s.current) return { show: null, state: s };
  let pending = s.pending;
  if (s.autoShown) pending = pending.filter(isMoment);
  if (!pending.length) return { show: null, state: { ...s, pending } };
  // Highest priority first; moments only after every popup.
  const next = [...pending].sort((a, b) => PRIORITY[b] - PRIORITY[a])[0];
  const popup = !isMoment(next);
  // Once a popup is chosen, the other popups wait for a later open.
  const rest = pending.filter((k) => k !== next && (popup ? isMoment(k) : true));
  return { show: next, state: { ...s, pending: rest, current: next, autoShown: s.autoShown || popup } };
}

export function enqueue(s: QueueState, k: QueueKind): QueueState {
  if (s.pending.includes(k) || s.current === k) return s;
  if (!isMoment(k) && s.autoShown) return s; // this open's popup was already used
  return { ...s, pending: [...s.pending, k] };
}

type Store = QueueState & {
  /** Ask for a popup / moment; it shows when allowed (see pickNext). */
  request: (k: QueueKind) => void;
  /** The current popup / moment closed. */
  done: (k: QueueKind) => void;
  setReady: (v: boolean) => void;
  setConsentDone: () => void;
  setInLevel: (v: boolean) => void;
};

export const usePopupQueue = create<Store>()((set, get) => {
  const advance = (s: QueueState) => set(pickNext(s).state);
  const state = (): QueueState => {
    const { pending, current, autoShown, ready, consentDone, inLevel } = get();
    return { pending, current, autoShown, ready, consentDone, inLevel };
  };
  return {
    ...INITIAL_QUEUE,
    request: (k) => advance(enqueue(state(), k)),
    done: (k) => {
      if (get().current !== k) return;
      advance({ ...state(), current: null });
    },
    setReady: (v) => advance({ ...state(), ready: v }),
    setConsentDone: () => advance({ ...state(), consentDone: true }),
    setInLevel: (v) => advance({ ...state(), inLevel: v }),
  };
});
