/**
 * Builds every sound effect into assets/sounds/sfx/*.m4a.
 *
 *   npx tsx scripts/make-sounds.ts
 *
 * - Downloads four CC0 Kenney.nl packs (cached in .sound-cache/, git-ignored) and picks a few files.
 * - Synthesizes the rest (water bloops, chimes, fanfare, ...) as WAV with the small DSP helpers below.
 * - With the system ffmpeg: mono 44.1 kHz, trims silence, normalizes loudness per sound
 *   (target mean volume, peaks ≤ -1 dBFS), encodes AAC .m4a.
 * - PERF: a pour must not call into expo-audio while drops fly (each play() blocks the iOS
 *   main thread). So the per-drop bloops, the bucket completion (splash + chime + coin
 *   clink) and the coin-fly clinks are only *parts*: they're mixed into pre-timed sequence
 *   files (pour_<drops>_c<completions>, coins_<ticks>) played with one call. Timings come
 *   from src/config/pourTimeline.ts, so re-run this after changing them.
 * Sources are listed in CREDITS.md.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  COIN_CLINK_MS,
  COIN_TICK_EVERY_MS,
  COIN_TICKS_MAX,
  coinFirstArrivalMs,
  POUR_SEQ_MAX_DONE,
  POUR_SEQ_MAX_DROPS,
  pourSoundFile,
  pourTimeline,
} from '../src/config/pourTimeline';

const ROOT = join(__dirname, '..');
const CACHE = join(ROOT, '.sound-cache');
const OUT = join(ROOT, 'assets', 'sounds', 'sfx');
const SR = 44100;

// ---------------------------------------------------------------- Kenney (CC0)

const PACKS: Record<string, string> = {
  'interface-sounds': 'https://kenney.nl/assets/interface-sounds',
  'impact-sounds': 'https://kenney.nl/assets/impact-sounds',
  'casino-audio': 'https://kenney.nl/assets/casino-audio',
};

/** Sound name → Kenney file (pack/file.ogg). */
const KENNEY: Record<string, string> = {
  click: 'interface-sounds/click_001.ogg',
  notExposed: 'interface-sounds/tick_002.ogg',
  noRoom: 'impact-sounds/impactSoft_medium_001.ogg',
  coin: 'casino-audio/chips-collide-1.ogg',
  coinTick: 'casino-audio/chip-lay-1.ogg',
  bucketPlus: 'interface-sounds/drop_002.ogg',
};

async function kenneyFile(rel: string): Promise<string> {
  const [pack, file] = rel.split('/');
  const dir = join(CACHE, pack);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    const page = await (await fetch(PACKS[pack])).text();
    const zipUrl = page.match(/https:\/\/kenney\.nl\/media\/pages\/assets\/[^"]+\.zip/)?.[0];
    if (!zipUrl) throw new Error(`no download link on ${PACKS[pack]}`);
    const zip = join(CACHE, `${pack}.zip`);
    writeFileSync(zip, Buffer.from(await (await fetch(zipUrl)).arrayBuffer()));
    execFileSync('unzip', ['-oq', zip, '-d', dir]);
  }
  const found = findFile(dir, file);
  if (!found) throw new Error(`${file} not in ${pack}`);
  return found;
}

function findFile(dir: string, name: string): string | null {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) {
      const f = findFile(p, name);
      if (f) return f;
    } else if (e === name) return p;
  }
  return null;
}

// ---------------------------------------------------------------- tiny synth

type Buf = Float32Array;
const buf = (sec: number): Buf => new Float32Array(Math.ceil(sec * SR));
const TAU = Math.PI * 2;

/** Seeded noise so the output is reproducible. */
let seed = 12345;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

/** Add an oscillator: freq(t) in Hz, amp(t) 0..1, shape. */
function osc(out: Buf, start: number, dur: number, freq: (t: number) => number, amp: (t: number) => number, shape: 'sine' | 'tri' | 'square' = 'sine', gain = 1) {
  let phase = 0;
  const s0 = Math.floor(start * SR);
  const n = Math.floor(dur * SR);
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const t = i / SR;
    phase += (TAU * freq(t)) / SR;
    const p = phase % TAU;
    const v = shape === 'sine' ? Math.sin(p) : shape === 'tri' ? (2 / Math.PI) * Math.asin(Math.sin(p)) : Math.sign(Math.sin(p)) * 0.6;
    out[s0 + i] += v * amp(t) * gain;
  }
}

/** Bell-like note: a few inharmonic partials with exponential decay. */
function bell(out: Buf, start: number, f: number, decay: number, gain = 1) {
  const partials: [number, number][] = [
    [1, 1],
    [2.0, 0.35],
    [2.76, 0.25],
    [5.4, 0.08],
  ];
  for (const [m, g] of partials) osc(out, start, decay * 4, () => f * m, (t) => Math.min(1, t / 0.003) * Math.exp(-t / (decay / m ** 0.5)), 'sine', gain * g);
}

/** RBJ biquad, applied in place over [start, start+dur). cutoff(t) may change over time. */
function filter(out: Buf, type: 'low' | 'band' | 'high', cutoff: (t: number) => number, q = 0.9, start = 0, dur = out.length / SR) {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const s0 = Math.floor(start * SR);
  const n = Math.min(out.length - s0, Math.floor(dur * SR));
  for (let i = 0; i < n; i++) {
    const w = (TAU * Math.min(cutoff(i / SR), SR * 0.45)) / SR;
    const alpha = Math.sin(w) / (2 * q);
    const cos = Math.cos(w);
    let b0: number, b1: number, b2: number;
    if (type === 'low') [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
    else if (type === 'high') [b0, b1, b2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
    else [b0, b1, b2] = [alpha, 0, -alpha];
    const a0 = 1 + alpha, a1 = -2 * cos, a2 = 1 - alpha;
    const x = out[s0 + i];
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    out[s0 + i] = y;
  }
}

/** Filtered noise burst mixed into `out`. */
function noise(out: Buf, start: number, dur: number, amp: (t: number) => number, type: 'low' | 'band' | 'high', cutoff: (t: number) => number, q = 0.9, gain = 1) {
  const tmp = buf(dur);
  for (let i = 0; i < tmp.length; i++) tmp[i] = (rnd() * 2 - 1) * amp(i / SR);
  filter(tmp, type, cutoff, q);
  const s0 = Math.floor(start * SR);
  for (let i = 0; i < tmp.length && s0 + i < out.length; i++) out[s0 + i] += tmp[i] * gain;
}

const env = (a: number, d: number) => (t: number) => Math.min(1, t / a) * Math.exp(-t / d);
const note = (semitonesFromA4: number) => 440 * 2 ** (semitonesFromA4 / 12);
// Note helpers (A4 = 0): C5 3, E5 7, G5 10, C6 15, E6 19, G6 22, A6 24
const C5 = note(3), E5 = note(7), G5 = note(10), C6 = note(15), E6 = note(19), G6 = note(22), A6 = note(24);

const SYNTH: Record<string, () => Buf> = {
  // 8 rising water "bloops": pour_0 … pour_7 (whole-tone steps up for a combo feel).
  ...Object.fromEntries(
    Array.from({ length: 8 }, (_, k) => [
      `pour_${k}`,
      () => {
        const b = buf(0.16);
        const f0 = 420 * 2 ** ((k * 2) / 12);
        osc(b, 0, 0.16, (t) => f0 * (1 + 1.3 * (1 - Math.exp(-t / 0.018))), env(0.002, 0.045));
        osc(b, 0, 0.16, (t) => 2 * f0 * (1 + 1.3 * (1 - Math.exp(-t / 0.018))), env(0.002, 0.02), 'sine', 0.15);
        return b;
      },
    ]),
  ),
  // Splash + bright three-note chime.
  bucketDone: () => {
    const b = buf(1.0);
    noise(b, 0, 0.3, env(0.004, 0.07), 'band', (t) => 3200 - t * 7000, 1.2, 0.8);
    bell(b, 0.05, C6, 0.25, 0.5);
    bell(b, 0.12, E6, 0.25, 0.5);
    bell(b, 0.19, G6, 0.35, 0.6);
    return b;
  },
  // Icy crackle + high shimmer.
  freeze: () => {
    const b = buf(0.8);
    for (let i = 0; i < 14; i++) bell(b, rnd() * 0.5, 2200 + rnd() * 2600, 0.06 + rnd() * 0.05, 0.25);
    const crackle = buf(0.6);
    for (let i = 0; i < crackle.length; i++) if (rnd() < 0.004) crackle[i] = (rnd() * 2 - 1) * (1 - i / crackle.length);
    filter(crackle, 'high', () => 3000, 0.7);
    for (let i = 0; i < crackle.length; i++) b[i] += crackle[i] * 0.9;
    noise(b, 0, 0.6, env(0.05, 0.2), 'high', () => 6000, 0.7, 0.15);
    return b;
  },
  // Quick "rewind" swoosh: noise sweeping down plus a falling tone.
  undo: () => {
    const b = buf(0.32);
    noise(b, 0, 0.3, (t) => Math.sin(Math.PI * Math.min(1, t / 0.3)), 'band', (t) => 2600 - t * 7000, 1.5, 0.9);
    osc(b, 0, 0.3, (t) => 900 - t * 1800, (t) => Math.sin(Math.PI * Math.min(1, t / 0.3)) * 0.25, 'tri');
    return b;
  },
  // Soft clock tick.
  timerTick: () => {
    const b = buf(0.05);
    osc(b, 0, 0.05, () => 2100, env(0.001, 0.008));
    osc(b, 0, 0.05, () => 1050, env(0.001, 0.012), 'sine', 0.4);
    return b;
  },
  // Short, rounded buzzer.
  timeUp: () => {
    const b = buf(0.5);
    const a = (t: number) => Math.min(1, t / 0.01) * (t < 0.38 ? 1 : Math.max(0, 1 - (t - 0.38) / 0.1));
    osc(b, 0, 0.48, () => 196, a, 'square', 0.5);
    osc(b, 0, 0.48, () => 207, a, 'square', 0.4);
    filter(b, 'low', () => 1400, 0.7);
    return b;
  },
  // Soft descending "wah-wah".
  stuck: () => {
    const b = buf(0.9);
    osc(b, 0, 0.32, () => 392, (t) => Math.min(1, t / 0.02) * (t < 0.26 ? 1 : 1 - (t - 0.26) / 0.06), 'tri', 0.7);
    osc(b, 0.3, 0.6, (t) => 330 - t * 110, (t) => Math.min(1, t / 0.02) * Math.max(0, 1 - t / 0.6), 'tri', 0.7);
    filter(b, 'low', (t) => (t < 0.3 ? 600 + 2400 * Math.sin((Math.PI * t) / 0.3) : 600 + 2000 * Math.sin((Math.PI * (t - 0.3)) / 0.6)), 1.4);
    return b;
  },
  // Cheerful fanfare, ≤ 1.5 s: C5 E5 G5 then a C major chord with a little sparkle.
  win: () => {
    const b = buf(1.35);
    const stac = (t: number) => Math.min(1, t / 0.01) * Math.exp(-t / 0.09);
    [C5, E5, G5].forEach((f, i) => {
      osc(b, i * 0.11, 0.2, () => f, stac, 'tri', 0.55);
      osc(b, i * 0.11, 0.2, () => f * 2, stac, 'sine', 0.15);
    });
    const hold = (t: number) => Math.min(1, t / 0.02) * Math.exp(-t / 0.45);
    for (const f of [C6, E6, G6]) {
      osc(b, 0.33, 1.0, (t) => f * (1 + 0.004 * Math.sin(TAU * 5.5 * t)), hold, 'tri', 0.35);
      osc(b, 0.33, 1.0, () => f * 2, hold, 'sine', 0.08);
    }
    for (let i = 0; i < 6; i++) bell(b, 0.36 + i * 0.07, note(27 + i * 2), 0.08, 0.12);
    return b;
  },
  // Gentle sad tone: G4 → E4 → C4.
  lose: () => {
    const b = buf(1.1);
    [note(-2), note(-5), note(-9)].forEach((f, i) => {
      const len = i === 2 ? 0.6 : 0.26;
      osc(b, i * 0.24, len, () => f, (t) => Math.min(1, t / 0.02) * Math.exp(-t / (i === 2 ? 0.3 : 0.12)), 'tri', 0.6);
    });
    filter(b, 'low', () => 1800, 0.7);
    return b;
  },
  // Very subtle popup whoosh.
  whoosh: () => {
    const b = buf(0.2);
    noise(b, 0, 0.18, (t) => Math.sin((Math.PI * t) / 0.18), 'band', (t) => 700 + 2200 * Math.sin((Math.PI * t) / 0.18), 1.1);
    return b;
  },
  // Daily claim: sparkly rising chime.
  dailyChime: () => {
    const b = buf(0.9);
    [G5, C6, E6, G6].forEach((f, i) => bell(b, i * 0.07, f, 0.28, 0.45));
    for (let i = 0; i < 5; i++) bell(b, 0.3 + i * 0.05, note(31 + i * 2), 0.06, 0.12);
    return b;
  },
  // Level start "ready" ping.
  ready: () => {
    const b = buf(0.6);
    bell(b, 0, E6, 0.12, 0.5);
    bell(b, 0.09, A6, 0.2, 0.6);
    return b;
  },
};

function wav(b: Buf): Buffer {
  const out = Buffer.alloc(44 + b.length * 2);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + b.length * 2, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(SR, 24);
  out.writeUInt32LE(SR * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(b.length * 2, 40);
  let peak = 0;
  for (const v of b) peak = Math.max(peak, Math.abs(v));
  const k = peak > 0 ? 0.89 / peak : 1;
  b.forEach((v, i) => out.writeInt16LE(Math.round(v * k * 32767), 44 + i * 2));
  return out;
}

// ---------------------------------------------------------------- normalize + encode

/**
 * Target loudness per sound: RMS (dBFS) of its loudest 50 ms window, which is
 * what the ear judges for short sounds (a whole-file mean under-rates bells
 * with long tails). Frequent / background sounds sit lower.
 */
const LOUDNESS: Record<string, number> = {
  default: -14,
  pour: -15,
  bucketDone: -13,
  win: -13,
  noRoom: -15,
  coin: -17,
  click: -18,
  coinTick: -20,
  notExposed: -22,
  timerTick: -22,
  whoosh: -24,
};

function ff(args: string[]) {
  return execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-y', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Decode any audio file to mono float samples. */
function decode(file: string): Float32Array {
  const raw = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(SR), '-'], {
    maxBuffer: 64 * 1024 * 1024,
  }).stdout as Buffer;
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + Math.floor(raw.length / 4) * 4));
}

/** Peak and loudest-50ms-window RMS, both in dBFS. */
function measure(file: string): { rms50: number; peak: number } {
  const x = decode(file);
  const win = Math.floor(0.05 * SR);
  let peak = 0;
  let best = 0;
  let acc = 0;
  for (let i = 0; i < x.length; i++) {
    peak = Math.max(peak, Math.abs(x[i]));
    acc += x[i] * x[i];
    if (i >= win) acc -= x[i - win] * x[i - win];
    if (i >= win - 1) best = Math.max(best, acc / win);
  }
  if (x.length < win) best = acc / Math.max(1, x.length);
  const db = (v: number) => 20 * Math.log10(Math.max(v, 1e-9));
  return { rms50: db(Math.sqrt(best)), peak: db(peak) };
}

/** Only mixed into sequences, never shipped on their own. */
const isPart = (name: string) => name.startsWith('pour_') || name === 'bucketDone' || name === 'coin' || name === 'coinTick';
/** Normalized parts, kept in memory for the sequence mixes. */
const parts = new Map<string, Float32Array>();

function process1(name: string, input: string) {
  const tmp = join(CACHE, `${name}.trim.wav`);
  // mono, 44.1 kHz, trim leading/trailing silence (via reverse), 5 ms fade out.
  ff([
    '-i', input,
    '-ac', '1', '-ar', String(SR),
    // Gentle compression first so ringing chimes can reach their loudness target without clipping.
    '-af', 'silenceremove=start_periods=1:start_threshold=-55dB,areverse,silenceremove=start_periods=1:start_threshold=-55dB,areverse,acompressor=threshold=-18dB:ratio=3:attack=3:release=120:makeup=2,apad=pad_dur=0.01',
    tmp,
  ]);
  const { rms50, peak } = measure(tmp);
  const target = LOUDNESS[name.startsWith('pour_') ? 'pour' : name] ?? LOUDNESS.default;
  const gain = Math.min(target - rms50, -1 - peak);
  if (isPart(name)) {
    const norm = join(CACHE, `${name}.norm.wav`);
    ff(['-i', tmp, '-af', `volume=${gain.toFixed(2)}dB`, '-c:a', 'pcm_f32le', norm]);
    parts.set(name, decode(norm));
    rmSync(norm);
  } else {
    ff(['-i', tmp, '-af', `volume=${gain.toFixed(2)}dB`, '-c:a', 'aac', '-b:a', '80k', '-movflags', '+faststart', join(OUT, `${name}.m4a`)]);
  }
  rmSync(tmp);
}

// ---------------------------------------------------------------- sequences

type Cue = { part: string; atMs: number };

/** Mix normalized parts at their offsets (levels unchanged), limit peaks to -1 dBFS, encode. */
function sequence(name: string, cues: Cue[]) {
  const pcs = cues.map((c) => {
    const x = parts.get(c.part);
    if (!x) throw new Error(`missing part ${c.part}`);
    return { x, at: Math.round((c.atMs / 1000) * SR) };
  });
  const out = new Float32Array(Math.max(...pcs.map((p) => p.at + p.x.length)) + Math.round(0.01 * SR));
  for (const { x, at } of pcs) for (let i = 0; i < x.length; i++) out[at + i] += x[i];
  const raw = join(CACHE, `${name}.f32`);
  writeFileSync(raw, Buffer.from(out.buffer));
  ff([
    '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', raw,
    // Overlapping parts may sum above the parts' own peaks: limit, but never re-level.
    '-af', 'alimiter=limit=0.89:attack=1:release=60:level=disabled',
    '-c:a', 'aac', '-b:a', '80k', '-movflags', '+faststart', join(OUT, `${name}.m4a`),
  ]);
  rmSync(raw);
}

function buildSequences() {
  for (let drops = 1; drops <= POUR_SEQ_MAX_DROPS; drops++) {
    for (let done = 0; done <= POUR_SEQ_MAX_DONE; done++) {
      const tl = pourTimeline(drops, done);
      const cues: Cue[] = [];
      for (let j = 0; j < drops; j++) cues.push({ part: `pour_${tl.bloopStep(j)}`, atMs: tl.bloopAt(j) });
      for (let n = 0; n < done; n++) {
        cues.push({ part: 'bucketDone', atMs: tl.completeAt(n) });
        cues.push({ part: 'coin', atMs: tl.completeAt(n) + COIN_CLINK_MS });
      }
      sequence(pourSoundFile(drops, done), cues);
    }
  }
  for (let ticks = 1; ticks <= COIN_TICKS_MAX; ticks++) {
    sequence(
      `coins_${ticks}`,
      Array.from({ length: ticks }, (_, i) => ({ part: 'coinTick', atMs: coinFirstArrivalMs() + i * COIN_TICK_EVERY_MS })),
    );
  }
}

/** Metro needs static require()s: write them out for src/services/sound.ts. */
function writeSourcesModule(files: string[]) {
  const names = files.filter((f) => f.endsWith('.m4a')).map((f) => f.slice(0, -4)).sort();
  const body = names.map((n) => `  ${n}: require('../../assets/sounds/sfx/${n}.m4a'),`).join('\n');
  writeFileSync(
    join(ROOT, 'src', 'services', 'sfxSources.ts'),
    `// GENERATED by scripts/make-sounds.ts. Do not edit.\nexport const SFX_SOURCES = {\n${body}\n} as const;\n`,
  );
}

async function main() {
  mkdirSync(CACHE, { recursive: true });
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  for (const [name, rel] of Object.entries(KENNEY)) process1(name, await kenneyFile(rel));
  for (const [name, make] of Object.entries(SYNTH)) {
    const w = join(CACHE, `${name}.wav`);
    writeFileSync(w, wav(make()));
    process1(name, w);
  }
  buildSequences();
  const files = readdirSync(OUT);
  writeSourcesModule(files);
  const total = files.reduce((s, f) => s + statSync(join(OUT, f)).size, 0);
  console.log(`${files.length} sounds → assets/sounds/sfx (${(total / 1024).toFixed(0)} KB)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
