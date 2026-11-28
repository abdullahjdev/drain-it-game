/**
 * Generate levels 1-300 from the difficulty curve (src/engine/curve.ts) into
 * ONE bundle, src/levels/levels.json, plus docs/levels-report.md.
 *
 *   npx tsx scripts/generate-levels.ts              # all levels (resumes from the cache)
 *   npx tsx scripts/generate-levels.ts --from 51 --to 100 --force
 *
 * Seed = level id, so re-running gives identical levels. Finished levels are
 * cached in .level-cache/levels.json (git-ignored) with a hash of their plan and
 * the generator settings; a re-run only generates what changed or is missing.
 * Then run scripts/validate-levels.ts.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { START_SLOTS } from '../src/engine/constants';
import { LAST_AUTHORED_LEVEL, planLevel, TIERS, type LevelPlan } from '../src/engine/curve';
import { colorCountsFor, generateLevel, mulberry32, stuckRate, type LayoutFamily } from '../src/engine/generator';
import { pictureForLevel, serializeLevel } from '../src/engine/level';
import type { LevelFile } from '../src/engine/types';

const ROOT = join(__dirname, '..');
const OUT = join(ROOT, 'src', 'levels', 'levels.json');
const REPORT = join(ROOT, 'docs', 'levels-report.md');
const CACHE_DIR = join(ROOT, '.level-cache');
const CACHE = join(CACHE_DIR, 'levels.json');

/** Bump when the generator's behavior changes, to invalidate the cache. */
const GEN_VERSION = 2;
/** Candidate layouts, cycled (easy-ish → hard). The first one inside the band wins. */
const FAMILIES: readonly LayoutFamily[] = [
  { kind: 'layers', follow: 0.9 },
  { kind: 'units', swaps: 1 },
  { kind: 'units', swaps: 2 },
  { kind: 'units', swaps: 3 },
  { kind: 'layers', follow: 0.75 },
  { kind: 'units', swaps: 4 },
  { kind: 'units', swaps: 5 },
  { kind: 'units', swaps: 6 },
  { kind: 'units', swaps: 8 },
];
const MAX_ATTEMPTS = 4000;
const SOLVER_NODES = 200_000;
/** Screen candidates with a few playouts, then confirm in-band ones with many. */
const SEARCH_PLAYOUTS = 48;
const CONFIRM_PLAYOUTS = 256;
/** The report's stuck rate is re-measured independently (separate RNG). */
const REPORT_PLAYOUTS = 256;

type Stats = {
  /** Stuck rate measured with REPORT_PLAYOUTS. */
  stuck: number;
  moves: number;
  attempts: number;
  family: string;
  inBand: boolean;
  /** No solvable layout in the budget: used the guaranteed easy layout. */
  fallback: boolean;
  ms: number;
};
type Entry = { hash: string; file: LevelFile; stats: Stats };

function arg(name: string, fallback: number): number {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const v = Number(process.argv[i + 1]);
  if (!Number.isInteger(v) || v < 1 || v > LAST_AUTHORED_LEVEL) throw new Error(`--${name} needs 1-${LAST_AUTHORED_LEVEL}`);
  return v;
}

const from = arg('from', 1);
const to = arg('to', LAST_AUTHORED_LEVEL);
const force = process.argv.includes('--force');

const settings = { GEN_VERSION, FAMILIES, MAX_ATTEMPTS, SOLVER_NODES, SEARCH_PLAYOUTS, CONFIRM_PLAYOUTS, REPORT_PLAYOUTS, START_SLOTS };
const hashOf = (plan: LevelPlan) => createHash('sha1').update(JSON.stringify({ plan, settings })).digest('hex').slice(0, 12);

const familyName = (f: LayoutFamily) => (f.kind === 'units' ? `units/${f.swaps}` : f.kind === 'layers' ? `layers/${f.follow}` : 'stripes');

function build(plan: LevelPlan): Entry {
  const t0 = Date.now();
  const rng = mulberry32(plan.id);
  const spec = { cols: plan.cols, rows: plan.rows, counts: colorCountsFor(plan.cols, plan.rows, plan.colors, rng) };
  const gen = generateLevel(plan.id, {
    difficulty: plan.tutorial ? 'tutorial' : 'think',
    spec,
    band: plan.tutorial ? undefined : plan.band,
    families: FAMILIES,
    slots: START_SLOTS,
    maxAttempts: MAX_ATTEMPTS,
    solverNodes: SOLVER_NODES,
    playouts: SEARCH_PLAYOUTS,
    confirmPlayouts: CONFIRM_PLAYOUTS,
  });
  const file = serializeLevel({
    id: plan.id,
    cols: plan.cols,
    rows: plan.rows,
    colors: plan.colors,
    grid: gen.grid,
    slots: START_SLOTS,
    time: plan.time,
    tier: plan.tier,
    hard: plan.hard,
    breather: plan.breather,
    picture: pictureForLevel(plan.id),
  });
  const stuck = stuckRate(gen.grid, START_SLOTS, mulberry32(plan.id * 31 + 7), REPORT_PLAYOUTS, plan.cols);
  return {
    hash: hashOf(plan),
    file,
    stats: {
      stuck,
      moves: gen.path.length,
      attempts: gen.attempts,
      family: familyName(gen.family),
      inBand: plan.tutorial || gen.inBand,
      fallback: gen.fallback && !plan.tutorial,
      ms: Date.now() - t0,
    },
  };
}

// ---------------------------------------------------------------- run

const cache: Record<string, Entry> = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};
mkdirSync(CACHE_DIR, { recursive: true });
const saveCache = () => writeFileSync(CACHE, JSON.stringify(cache));

const t0 = Date.now();
let made = 0;
let reused = 0;
const tty = process.stdout.isTTY;
for (let id = from; id <= to; id++) {
  const plan = planLevel(id);
  const hit = cache[id];
  if (!force && hit && hit.hash === hashOf(plan)) {
    reused++;
  } else {
    cache[id] = build(plan);
    made++;
    if (made % 10 === 0) saveCache();
  }
  const e = cache[id];
  const done = id - from + 1;
  const total = to - from + 1;
  const bar = '#'.repeat(Math.round((done / total) * 30)).padEnd(30, '.');
  const line =
    `[${bar}] ${String(done).padStart(3)}/${total}  level ${String(id).padStart(3)} ` +
    `t${plan.tier} ${plan.cols}x${plan.rows} ${plan.colors}c target ${plan.band.target.toFixed(2)} → ${e.stats.stuck.toFixed(2)} ` +
    `${e.stats.family}${e.stats.fallback ? ' FALLBACK' : ''}${e.stats.inBand ? '' : ' (closest)'}`;
  if (tty) process.stdout.write(`\r${line.padEnd(110)}`);
  else if (done % 25 === 0 || done === total) console.log(line);
}
if (tty) process.stdout.write('\n');
saveCache();

// Every authored level must be there before writing the bundle.
const missing: number[] = [];
for (let id = 1; id <= LAST_AUTHORED_LEVEL; id++) if (!cache[id] || cache[id].hash !== hashOf(planLevel(id))) missing.push(id);
if (missing.length) {
  console.log(`Generated ${made}, reused ${reused}. Not writing levels.json: ${missing.length} level(s) missing or stale (e.g. ${missing.slice(0, 5).join(', ')}). Run without --from/--to.`);
  process.exit(0);
}

const files = Array.from({ length: LAST_AUTHORED_LEVEL }, (_, i) => cache[i + 1].file);
// One level per line: small diffs, still one file.
writeFileSync(OUT, '[\n' + files.map((f) => '  ' + JSON.stringify(f)).join(',\n') + '\n]\n');
writeReport();
const secs = ((Date.now() - t0) / 1000).toFixed(1);
console.log(`Generated ${made}, reused ${reused} in ${secs}s → src/levels/levels.json, docs/levels-report.md`);

// ---------------------------------------------------------------- report

function writeReport() {
  const rows = Array.from({ length: LAST_AUTHORED_LEVEL }, (_, i) => ({ plan: planLevel(i + 1), ...cache[i + 1] }));
  const genMs = rows.reduce((s, r) => s + r.stats.ms, 0);
  const fallbacks = rows.filter((r) => r.stats.fallback);
  const offBand = rows.filter((r) => !r.stats.inBand);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const f2 = (v: number) => v.toFixed(2);

  const out: string[] = [];
  out.push('# Levels report', '');
  out.push(`Generated by \`scripts/generate-levels.ts\` (seed = level id). Starting slots: ${START_SLOTS} for every level.`);
  out.push(
    `Stuck rate = share of ${REPORT_PLAYOUTS} random playouts that get stuck (higher = harder for a careless player). ` +
      `Target band = curve target ± 0.05: candidates are screened with ${SEARCH_PLAYOUTS} playouts and confirmed with ${CONFIRM_PLAYOUTS}. Total generation time: ${(genMs / 1000).toFixed(1)}s.`,
    '',
  );
  out.push('## Tiers', '');
  out.push('| Tier | Levels | Grid | Colors | Timer | Target range | Measured stuck (min / avg / max) | Avg moves | Hard | Breathers | Off-band | Fallbacks |');
  out.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const t of TIERS) {
    const rs = rows.filter((r) => r.plan.tier === t.tier);
    const st = rs.map((r) => r.stats.stuck);
    out.push(
      `| ${t.tier} | ${t.from}-${t.to} | ${t.sizes.map((s) => `${s.cols}x${s.rows}`).join(' / ')} | ${t.sizes.map((s) => s.colors).join(' / ')} | ` +
        `${t.sizes.map((s) => `${s.time}s`).join(' / ')} | ${f2(t.lo)} → ${f2(t.hi)} | ${f2(Math.min(...st))} / ${f2(avg(st))} / ${f2(Math.max(...st))} | ` +
        `${avg(rs.map((r) => r.stats.moves)).toFixed(1)} | ${rs.filter((r) => r.plan.hard).length} | ${rs.filter((r) => r.plan.breather).length} | ` +
        `${rs.filter((r) => !r.stats.inBand).length} | ${rs.filter((r) => r.stats.fallback).length} |`,
    );
  }
  out.push('');
  out.push('## Fallbacks', '');
  if (fallbacks.length === 0) out.push('None: every level found a solvable layout with 2 slots (no fallback, never 3 slots).', '');
  else for (const r of fallbacks) out.push(`- Level ${r.plan.id}: no solvable layout in ${MAX_ATTEMPTS} attempts, used the easy striped layout.`);
  out.push('## Off-band levels', '');
  if (offBand.length === 0) out.push('None: every level landed in its target band during the search.', '');
  else {
    out.push('No candidate landed inside the band; the closest solvable one was kept.', '');
    for (const r of offBand) out.push(`- Level ${r.plan.id}: target ${f2(r.plan.band.target)}, got ${f2(r.stats.stuck)}`);
    out.push('');
  }
  out.push('## All levels', '');
  out.push('| Level | Tier | Size | Colors | Counts | Time | Target | Stuck | Moves | Layout | Flag |');
  out.push('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) {
    const counts: number[] = new Array<number>(r.file.colors).fill(0);
    for (const ch of r.file.grid) if (ch !== '.') counts[Number(ch)]++;
    const flag = r.plan.tutorial ? 'tutorial' : r.plan.hard ? '**HARD**' : r.plan.breather ? 'breather' : '';
    out.push(
      `| ${r.plan.id} | ${r.plan.tier} | ${r.file.cols}x${r.file.rows} | ${r.file.colors} | ${counts.join('+')} | ${r.file.time}s | ` +
        `${f2(r.plan.band.target)} | ${f2(r.stats.stuck)}${r.stats.inBand ? '' : ' *'} | ${r.stats.moves} | ${r.stats.family}${r.stats.fallback ? ' (fallback)' : ''} | ${flag} |`,
    );
  }
  out.push('', '`*` = outside its band (closest found).', '');
  mkdirSync(join(ROOT, 'docs'), { recursive: true });
  writeFileSync(REPORT, out.join('\n'));
}
