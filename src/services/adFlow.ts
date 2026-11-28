/**
 * Ad startup order (App Review 2.1): when the iOS App Tracking Transparency
 * status is still undetermined, the ATT prompt must come BEFORE the ad SDK is
 * initialized or any ad is requested. PURE: no React Native / SDK imports; the
 * driver in services/ads.ts feeds it events and runs the effects it returns.
 *
 * ATT undetermined (first launch on iOS):
 *   loader: no AdMob at all (no consent call, no init, no preload)
 *   → loading screen gone AND AppState active → wait SETTLE_MS
 *   → UMP requestInfoUpdate + GDPR form if required (EU/UK), Google's order
 *   → requestTrackingPermissionsAsync()
 *   → any answer: initAds (request configuration, initialize, preloads).
 *   iOS ignores the request while the app isn't active (it returns
 *   undetermined at once): try again once it's active. The game gate (Level 1
 *   intro/timer) stays closed until the prompt is answered, or until it was
 *   ignored MAX_ATT_TRIES times (then the game goes on, ads stay off until a
 *   later attempt gets an answer).
 * ATT already decided, or not iOS: 'legacy' (prepareAds under the loader,
 *   startAds from home), unchanged.
 */
export type AttStatus = 'undetermined' | 'granted' | 'denied' | 'unavailable';

export type AdFlowStep =
  | 'reading' // ATT status not known yet
  | 'legacy' // ATT decided before this launch (or not iOS): existing flow
  | 'waiting' // undetermined: wait for the reveal + an active app
  | 'settling' // active: SETTLE_MS before asking
  | 'consent' // UMP info update + GDPR form if required
  | 'asking' // the ATT prompt was requested
  | 'answered'; // ATT answered this launch: ads may start

export type AdFlowState = {
  step: AdFlowStep;
  att: AttStatus | null;
  shown: boolean;
  active: boolean;
  /** UMP consent step already done this launch (retries skip it). */
  consentDone: boolean;
  /** ATT requests that came back undetermined (ignored by iOS). */
  attempts: number;
  /** After MAX_ATT_TRIES ignored requests the app must go inactive → active before the next try (no busy loop). */
  needReactivate: boolean;
  /** The game may run (Level 1 intro/timer). */
  gameGateOpen: boolean;
  /** Bumped every time a settle timer starts; a stale timer's event is ignored. */
  settleId: number;
};

export type AdFlowEvent =
  | { type: 'attRead'; status: AttStatus }
  | { type: 'shown' }
  | { type: 'appState'; active: boolean }
  | { type: 'settled'; id: number }
  | { type: 'consentDone' }
  | { type: 'attResult'; status: AttStatus };

export type AdFlowEffect =
  | { type: 'settleTimer'; id: number; ms: number }
  | { type: 'consent' }
  | { type: 'requestAtt' }
  | { type: 'openGameGate' }
  | { type: 'initAds' };

export const SETTLE_MS = 600;
export const MAX_ATT_TRIES = 2;

export const INITIAL_AD_FLOW: AdFlowState = {
  step: 'reading',
  att: null,
  shown: false,
  active: false,
  consentDone: false,
  attempts: 0,
  needReactivate: false,
  gameGateOpen: false,
  settleId: 0,
};

/** The ad SDK may be initialized and ads requested. */
export function adsAllowed(s: AdFlowState): boolean {
  return s.step === 'legacy' || s.step === 'answered';
}

type Out = { state: AdFlowState; effects: AdFlowEffect[] };

const openGate = (s: AdFlowState, effects: AdFlowEffect[]): AdFlowState => {
  if (s.gameGateOpen) return s;
  effects.push({ type: 'openGameGate' });
  return { ...s, gameGateOpen: true };
};

/** waiting → settling once the app is shown and active (and reactivated after an ignored request). */
function maybeSettle(s: AdFlowState, effects: AdFlowEffect[]): AdFlowState {
  if (s.step !== 'waiting' || !s.shown || !s.active || s.needReactivate) return s;
  const id = s.settleId + 1;
  effects.push({ type: 'settleTimer', id, ms: SETTLE_MS });
  return { ...s, step: 'settling', settleId: id };
}

export function adFlowStep(s: AdFlowState, e: AdFlowEvent): Out {
  const effects: AdFlowEffect[] = [];
  let n = s;
  switch (e.type) {
    case 'attRead':
      if (n.step !== 'reading') break;
      if (e.status !== 'undetermined') {
        n = openGate({ ...n, att: e.status, step: 'legacy' }, effects);
      } else {
        n = maybeSettle({ ...n, att: e.status, step: 'waiting' }, effects);
      }
      break;
    case 'shown':
      n = maybeSettle({ ...n, shown: true }, effects);
      break;
    case 'appState':
      n = { ...n, active: e.active, needReactivate: e.active ? n.needReactivate : false };
      // The ATT alert itself makes the app inactive: 'asking' and 'consent' ignore it.
      if (n.step === 'settling' && !e.active) n = { ...n, step: 'waiting' };
      n = maybeSettle(n, effects);
      break;
    case 'settled':
      if (n.step !== 'settling' || e.id !== n.settleId) break;
      if (!n.consentDone) {
        n = { ...n, step: 'consent' };
        effects.push({ type: 'consent' });
      } else {
        n = { ...n, step: 'asking' };
        effects.push({ type: 'requestAtt' });
      }
      break;
    case 'consentDone':
      if (n.step !== 'consent') break;
      n = { ...n, consentDone: true };
      if (n.active) {
        n = { ...n, step: 'asking' };
        effects.push({ type: 'requestAtt' });
      } else {
        n = { ...n, step: 'waiting' };
      }
      break;
    case 'attResult':
      if (n.step !== 'asking') break;
      if (e.status !== 'undetermined') {
        n = openGate({ ...n, att: e.status, step: 'answered' }, effects);
        effects.push({ type: 'initAds' });
      } else {
        // Ignored (app not active): retry after SETTLE_MS; after MAX_ATT_TRIES the game goes on
        // and the next try waits for the app to become active again.
        const attempts = n.attempts + 1;
        const giveUp = attempts >= MAX_ATT_TRIES;
        n = { ...n, attempts, step: 'waiting', needReactivate: giveUp };
        if (giveUp) n = openGate(n, effects);
        n = maybeSettle(n, effects);
      }
      break;
  }
  return { state: n, effects };
}
