import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

import { whenAudioUnlocked } from './audioUnlock';
import { checkNativeCall } from './pourGuard';
import { mark } from './startup';

/**
 * Background music: assets/sounds/music.mp3 looping at ~35%.
 * - fades in over 1 s when it (re)starts
 * - ducks to 10% while any popup is open (ModalCard calls duck())
 * - pauses during ads and while the app is in the background, resumes after
 * The target volume is recomputed from these flags whenever one changes.
 */
const VOLUME = 0.35;
const DUCKED = 0.1;
const FADE_IN_MS = 1000;
const FADE_MS = 250;
const TICK = 30;

let player: AudioPlayer | null = null;
let enabled = true;
let started = false;
let appActive = true;
let adPlaying = false;
const ducks = new Set<number>();
let nextDuck = 1;

let current = 0;
let fadeTimer: ReturnType<typeof setInterval> | null = null;

function target(): number {
  if (!started || !enabled || !appActive || adPlaying) return 0;
  return ducks.size > 0 ? DUCKED : VOLUME;
}

let fadeTarget = -1;

function fadeTo(to: number, ms: number) {
  if (!player) return;
  // Nothing to change: don't touch the native player (e.g. a store update re-applying settings).
  if (to === fadeTarget && (fadeTimer || current === to)) return;
  checkNativeCall('music fade');
  fadeTarget = to;
  const p = player;
  if (fadeTimer) clearInterval(fadeTimer);
  if (to > 0 && !p.playing) {
    try {
      p.play();
    } catch (e) {
      console.warn('[music] play failed', e);
    }
  }
  const from = current;
  const t0 = Date.now();
  fadeTimer = setInterval(() => {
    const k = Math.min(1, (Date.now() - t0) / ms);
    current = from + (to - from) * k;
    p.volume = current;
    if (k >= 1) {
      if (fadeTimer) clearInterval(fadeTimer);
      fadeTimer = null;
      if (to === 0 && p.playing) p.pause();
    }
  }, TICK);
}

function update(ms = FADE_MS) {
  const to = target();
  // Coming up from silence always gets the long fade-in.
  fadeTo(to, current === 0 && to > 0 ? FADE_IN_MS : ms);
}

/** Start the loop (once fonts/progress are ready). Safe to call again. */
/** Create the (silent) player: done under the loading screen, so the reveal only starts playback. */
function prepare() {
  if (player) return;
  try {
    player = createAudioPlayer(require('../../assets/sounds/music.mp3'), { keepAudioSessionActive: true });
    player.loop = true;
    player.volume = 0;
    mark('music player created');
  } catch (e) {
    console.warn('[music] load failed', e);
  }
}

function start() {
  prepare();
  if (!player) return;
  // On web, browsers only allow audio after the first tap.
  whenAudioUnlocked(() => {
    started = true;
    mark('music started');
    update();
  });
}

function setEnabled(v: boolean) {
  if (enabled === v) return;
  enabled = v;
  update();
}

function setAppActive(v: boolean) {
  if (appActive === v) return;
  appActive = v;
  // Leaving the app: stop right away (no fade while backgrounding).
  if (!v) fadeTo(0, TICK);
  else update();
}

function setAdPlaying(v: boolean) {
  if (adPlaying === v) return;
  adPlaying = v;
  update();
}

/** Duck while a popup is open. Returns the release function. */
function duck(): () => void {
  const id = nextDuck++;
  ducks.add(id);
  update();
  return () => {
    if (ducks.delete(id)) update();
  };
}

export const music = { prepare, start, setEnabled, setAppActive, setAdPlaying, duck };
