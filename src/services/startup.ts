/**
 * Startup trace + reveal gate state, available in every build (diagnostics:
 * hold the "Drain It" title on home for 3 s). Records:
 * - native launch timings React Native exposes (process start → JS bundle start),
 * - JS marks (fonts, saved progress, images, sounds, ads, first screen, gate …),
 * - when the loading screen lifted and why (settled | timeout),
 * - every JS-thread gap (timer heartbeat) and UI-thread gap (frame probe in
 *   app/_layout) over STALL_MS, until AFTER_REVEAL_MS after the reveal. Freezes
 *   after the reveal are listed separately: the target is none.
 * Times are ms since JS started (this module is imported first).
 */
const now = () => performance.now();
const T0 = now();

export const STALL_MS = 100;
/** Freezes are tracked until this long after the loading screen lifts. */
export const AFTER_REVEAL_MS = 10_000;
/** After the reveal nothing heavy may START for this long (ad loads, consent form…). */
export const QUIET_AFTER_REVEAL_MS = 3000;

type Mark = { name: string; t: number };
type Stall = { thread: 'JS' | 'UI'; at: number; ms: number };
export type RevealReason = 'settled' | 'timeout';

const marks: Mark[] = [];
const stalls: Stall[] = [];
let revealAt: number | null = null;
let revealReason: RevealReason | null = null;

/** Record a startup milestone (first time only per name). */
export function mark(name: string) {
  if (marks.some((m) => m.name === name)) return;
  marks.push({ name, t: now() - T0 });
}

export function since(): number {
  return now() - T0;
}

/** Keep probing for freezes until AFTER_REVEAL_MS after the reveal. */
export function probing(): boolean {
  return revealAt === null || since() < revealAt + AFTER_REVEAL_MS;
}

/** From the UI-thread frame probe (app/_layout). */
export function reportUiStall(atMs: number, ms: number) {
  stalls.push({ thread: 'UI', at: atMs, ms });
}

// JS heartbeat: a 50 ms timer; a late tick = the JS thread was busy.
(() => {
  let last = now();
  const id = setInterval(() => {
    const t = now();
    const gap = t - last - 50;
    if (gap > STALL_MS) stalls.push({ thread: 'JS', at: last - T0, ms: gap });
    last = t;
    if (!probing()) clearInterval(id);
  }, 50);
})();

// ---------------------------------------------------------------- reveal

const revealWaiters: (() => void)[] = [];

/** The loading screen starts lifting: the first screen is visible and must be fully responsive. */
export function markReveal(reason: RevealReason) {
  if (revealAt !== null) return;
  revealAt = since();
  revealReason = reason;
  mark(`gate opened (${reason})`);
  revealWaiters.splice(0).forEach((cb) => cb());
}

export function isAppShown(): boolean {
  return revealAt !== null;
}

/** Resolves once the loading screen starts lifting (at once if it already has). */
export function whenAppShown(): Promise<void> {
  return revealAt !== null ? Promise.resolve() : new Promise((r) => revealWaiters.push(r));
}

/**
 * Heavy work (ad loads, consent form…) may run under the loading screen, or
 * once QUIET_AFTER_REVEAL_MS have passed since the reveal, never in between.
 */
export function heavyAllowed(): boolean {
  return revealAt === null || since() >= revealAt + QUIET_AFTER_REVEAL_MS;
}

/** Resolves when heavy work is allowed (see heavyAllowed). */
export function whenHeavyAllowed(): Promise<void> {
  if (revealAt === null) return Promise.resolve();
  const wait = revealAt + QUIET_AFTER_REVEAL_MS - since();
  return wait > 0 ? new Promise((r) => setTimeout(r, wait)) : Promise.resolve();
}

// ---------------------------------------------------------------- ATT (tracking) gate

let gameGateOpen = false;
const gameGateWaiters: (() => void)[] = [];

/**
 * The game may start its intro/timer: the ATT prompt (first launch on iOS) was
 * answered, or wasn't needed. Opened by services/ads.ts (web: at once).
 */
export function openGameGate() {
  if (gameGateOpen) return;
  gameGateOpen = true;
  mark('game gate open');
  gameGateWaiters.splice(0).forEach((cb) => cb());
}

export function isGameGateOpen(): boolean {
  return gameGateOpen;
}

export function whenGameGateOpen(): Promise<void> {
  return gameGateOpen ? Promise.resolve() : new Promise((r) => gameGateWaiters.push(r));
}

let attStatus = 'unknown';
const attRequests: number[] = [];

/** ATT status for the diagnostics; `requested` = requestTrackingPermissionsAsync was just called. */
export function recordAtt(status: string, requested = false) {
  attStatus = status;
  if (requested) attRequests.push(since());
}

// ---------------------------------------------------------------- first screen

let screenReadyResolve: (() => void) | null = null;
const screenReadyPromise = new Promise<void>((r) => (screenReadyResolve = r));

/** The first real screen (home, or Level 1 for a new player) has laid out. */
export function markScreenReady() {
  if (!screenReadyResolve) return;
  mark('first screen laid out');
  screenReadyResolve();
  screenReadyResolve = null;
}

export function whenScreenReady(): Promise<void> {
  return screenReadyPromise;
}

// ---------------------------------------------------------------- report

function nativeTimings(): string[] {
  try {
    const s = (performance as unknown as { rnStartupTiming?: Record<string, number | null | undefined> }).rnStartupTiming;
    if (!s || typeof s.startTime !== 'number') return [];
    const rel = (v: number | null | undefined) => (typeof v === 'number' ? `${Math.round(v - T0)}` : '?');
    return [
      `native: app start ${rel(s.startTime)}`,
      `native: JS runtime init ${rel(s.initializeRuntimeStart)}`,
      `native: bundle start ${rel(s.executeJavaScriptBundleEntryPointStart)}`,
      `native: RN ready ${rel(s.endTime)}`,
    ];
  } catch {
    return [];
  }
}

const fmt = (s: Stall) => `  ${s.thread} ${Math.round(s.ms)} ms at ${Math.round(s.at)}`;

/** The whole trace as text lines (ms relative to JS start; native ones are negative). */
export function startupReport(): string[] {
  const lines = [...nativeTimings(), 'js: start 0'];
  for (const m of marks) lines.push(`${m.name} ${Math.round(m.t)}`);
  lines.push(
    `ATT: ${attStatus}, ${attRequests.length ? `requested at ${attRequests.map((t) => Math.round(t)).join(', ')} ms` : 'not requested this launch'}`,
  );
  lines.push(revealAt === null ? 'gate: not opened yet' : `gate opened at ${Math.round(revealAt)} ms, reason: ${revealReason}`);
  const sorted = stalls.filter((s) => s.ms >= STALL_MS).sort((a, b) => a.at - b.at);
  const before = revealAt === null ? sorted : sorted.filter((s) => s.at < revealAt!);
  const after = revealAt === null ? [] : sorted.filter((s) => s.at + s.ms > revealAt! && s.at < revealAt! + AFTER_REVEAL_MS);
  lines.push(`freezes > ${STALL_MS} ms AFTER reveal (first ${AFTER_REVEAL_MS / 1000} s): ${after.length ? after.length : 'none'}`);
  for (const s of after) lines.push(fmt(s));
  lines.push(`freezes > ${STALL_MS} ms under the loader: ${before.length || 'none'}`);
  for (const s of before.slice(0, 30)) lines.push(fmt(s));
  return lines;
}
