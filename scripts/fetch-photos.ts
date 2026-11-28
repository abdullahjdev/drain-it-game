/**
 * Hidden-picture photos from Pexels.
 *
 *   npx tsx scripts/fetch-photos.ts fetch    # download candidates → .photo-candidates/ (git-ignored)
 *   npx tsx scripts/fetch-photos.ts sheets   # numbered contact sheets for manual review
 *   npx tsx scripts/fetch-photos.ts shrink   # re-encode selected photos over 120 KB from their originals
 *   npx tsx scripts/fetch-photos.ts build    # scripts/photo-selection.json → assets/photos + src/photos/manifest.ts
 *
 * Needs PEXELS_API_KEY in .env (loaded with dotenv). The key is never logged.
 * Pexels license: free to use; we credit Pexels and each photographer in Settings → Photo credits.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { config } from 'dotenv';
import sharp from 'sharp';

const ROOT = join(__dirname, '..');
const STAGE = join(ROOT, '.photo-candidates');
const OUT = join(ROOT, 'assets', 'photos');
const MANIFEST = join(ROOT, 'src', 'photos', 'manifest.ts');
const SELECTION = join(__dirname, 'photo-selection.json');

const W = 900;
const H = 1200;
const MAX_BYTES = 120 * 1024;

export type Theme = 'animals' | 'sweets' | 'flowers' | 'beach' | 'mountains' | 'colorful';

/** Several queries per theme; results are pooled and filtered. */
const QUERIES: Record<Theme, string[]> = {
  animals: ['cute kitten', 'cute puppy', 'bunny rabbit', 'red panda', 'giant panda', 'colorful parrot', 'tropical fish', 'baby goat', 'hamster'],
  sweets: ['colorful macarons', 'strawberries', 'cupcakes colorful', 'fruit bowl colorful', 'donuts sprinkles', 'watermelon slices', 'berries'],
  flowers: ['tulips field', 'sunflower', 'pink flowers', 'cherry blossom', 'colorful flowers', 'lavender field', 'daisy'],
  beach: ['tropical beach', 'turquoise sea', 'palm tree beach', 'maldives water', 'seashells sand'],
  mountains: ['mountain lake', 'alpine lake', 'snowy mountains blue sky', 'green valley mountains', 'waterfall green'],
  colorful: ['colorful balloons', 'hot air balloons', 'rainbow', 'colorful candy', 'lollipops', 'colorful umbrellas', 'colorful macaw'],
};

/** Words in Pexels' alt text that usually mean people, text or a gloomy mood. */
const BLOCK = /\b(person|people|man|men|woman|women|girl|boy|child|children|kid|kids|baby(?! goat)|hand|hands|finger|fingers|face|holding|model|portrait of a|couple|family|crowd|tourist|text|sign|logo|brand|night|dark|fog|foggy|storm|rain(?!bow)|dead|halloween|skull|smoke|gun|knife|cigarette|beer|wine|cocktail|alcohol)\b/i;

type PexelsPhoto = {
  id: number;
  width: number;
  height: number;
  url: string;
  photographer: string;
  photographer_url: string;
  avg_color: string;
  alt: string;
  src: { original: string };
};

type Candidate = {
  pexelsId: number;
  theme: Theme;
  photographer: string;
  photographerUrl: string;
  pexelsUrl: string;
  alt: string;
};

function apiKey(): string {
  config({ path: join(ROOT, '.env'), quiet: true });
  const key = process.env.PEXELS_API_KEY ?? process.env.PIXELS_API_KEY;
  if (!key) throw new Error('PEXELS_API_KEY is not set in .env');
  if (!process.env.PEXELS_API_KEY) console.warn('Note: using PIXELS_API_KEY from .env; consider renaming it to PEXELS_API_KEY.');
  return key;
}

function luminance(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

async function search(key: string, query: string, page = 1): Promise<PexelsPhoto[]> {
  const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&orientation=portrait&per_page=40&page=${page}`;
  const res = await fetch(url, { headers: { Authorization: key } });
  if (!res.ok) throw new Error(`Pexels search "${query}" failed: HTTP ${res.status}`);
  const json = (await res.json()) as { photos: PexelsPhoto[] };
  return json.photos;
}

/**
 * Center-crop to 3:4, 900x1200, WebP; lowers quality until it's ≤ 120 KB. Very
 * detailed photos that still don't fit at q40 get a light blur (σ 0.6), which
 * is invisible at tank size but compresses much better.
 */
async function toWebp(input: Buffer): Promise<Buffer> {
  const base = sharp(input).rotate().resize(W, H, { fit: 'cover', position: 'centre' });
  let out: Buffer | null = null;
  for (const soften of [false, true]) {
    const img = soften ? base.clone().blur(0.6) : base.clone();
    for (const q of [75, 70, 65, 60, 55, 50, 45, 40]) {
      out = await img.clone().webp({ quality: q, effort: 6, smartSubsample: true }).toBuffer();
      if (out.length <= MAX_BYTES) return out;
    }
  }
  return out!;
}

async function fetchCandidates(perTheme: number) {
  const key = apiKey();
  mkdirSync(STAGE, { recursive: true });
  const seen = new Set<number>();
  const all: Candidate[] = [];
  for (const theme of Object.keys(QUERIES) as Theme[]) {
    const pool: { p: PexelsPhoto; q: string }[] = [];
    for (const q of QUERIES[theme]) {
      for (const p of await search(key, q)) pool.push({ p, q });
    }
    // Round-robin across queries so each theme gets variety.
    const byQuery = new Map<string, PexelsPhoto[]>();
    for (const { p, q } of pool) {
      if (seen.has(p.id) || BLOCK.test(p.alt ?? '') || luminance(p.avg_color ?? '#000') < 0.33) continue;
      if (p.height < p.width) continue;
      seen.add(p.id);
      byQuery.set(q, [...(byQuery.get(q) ?? []), p]);
    }
    const picked: PexelsPhoto[] = [];
    for (let round = 0; picked.length < perTheme && round < 40; round++)
      for (const list of byQuery.values()) if (list[round] && picked.length < perTheme) picked.push(list[round]);

    for (const p of picked) {
      const file = join(STAGE, `${p.id}.webp`);
      if (!existsSync(file)) {
        const img = await fetch(`${p.src.original}?auto=compress&cs=tinysrgb&w=1200`);
        if (!img.ok) {
          console.warn(`  skip ${p.id}: HTTP ${img.status}`);
          continue;
        }
        writeFileSync(file, await toWebp(Buffer.from(await img.arrayBuffer())));
      }
      all.push({
        pexelsId: p.id,
        theme,
        photographer: p.photographer,
        photographerUrl: p.photographer_url,
        pexelsUrl: p.url,
        alt: p.alt ?? '',
      });
    }
    console.log(`${theme.padEnd(10)} ${picked.length} candidates`);
  }
  writeFileSync(join(STAGE, 'candidates.json'), JSON.stringify(all, null, 2));
  console.log(`\n${all.length} candidates in .photo-candidates/`);
}

async function contactSheets() {
  const cands = JSON.parse(readFileSync(join(STAGE, 'candidates.json'), 'utf8')) as Candidate[];
  const tw = 180;
  const th = 240;
  const cols = 5;
  const rows = 4;
  for (const f of readdirSync(STAGE)) if (f.startsWith('sheet-')) rmSync(join(STAGE, f));
  for (let s = 0; s * cols * rows < cands.length; s++) {
    const chunk = cands.slice(s * cols * rows, (s + 1) * cols * rows);
    const tiles = await Promise.all(
      chunk.map(async (c, i) => {
        const label = Buffer.from(
          `<svg width="${tw}" height="26"><rect width="${tw}" height="26" fill="black" opacity="0.6"/><text x="6" y="19" font-size="16" font-family="sans-serif" fill="white">${c.pexelsId} ${c.theme}</text></svg>`,
        );
        const img = await sharp(join(STAGE, `${c.pexelsId}.webp`))
          .resize(tw, th)
          .composite([{ input: label, top: 0, left: 0 }])
          .png()
          .toBuffer();
        return { input: img, left: (i % cols) * tw, top: Math.floor(i / cols) * th };
      }),
    );
    const out = join(STAGE, `sheet-${String(s + 1).padStart(2, '0')}.png`);
    await sharp({ create: { width: cols * tw, height: rows * th, channels: 3, background: '#222' } })
      .composite(tiles)
      .png()
      .toFile(out);
    console.log(out);
  }
}

/** Re-download the originals of selected photos that are still over MAX_BYTES and re-encode them. */
async function shrink() {
  const key = apiKey();
  const order = JSON.parse(readFileSync(SELECTION, 'utf8')) as number[];
  for (const pid of order) {
    const file = join(STAGE, `${pid}.webp`);
    if (statSync(file).size <= MAX_BYTES) continue;
    const meta = await fetch(`https://api.pexels.com/v1/photos/${pid}`, { headers: { Authorization: key } });
    if (!meta.ok) throw new Error(`Pexels photo ${pid}: HTTP ${meta.status}`);
    const p = (await meta.json()) as PexelsPhoto;
    const img = await fetch(`${p.src.original}?auto=compress&cs=tinysrgb&w=1200`);
    const out = await toWebp(Buffer.from(await img.arrayBuffer()));
    writeFileSync(file, out);
    console.log(`${pid}: ${Math.round(out.length / 1024)} KB`);
  }
}

function build() {
  const cands = new Map(
    (JSON.parse(readFileSync(join(STAGE, 'candidates.json'), 'utf8')) as Candidate[]).map((c) => [c.pexelsId, c]),
  );
  const order = JSON.parse(readFileSync(SELECTION, 'utf8')) as number[];
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  mkdirSync(join(ROOT, 'src', 'photos'), { recursive: true });
  const lines: string[] = [];
  let bytes = 0;
  order.forEach((pid, i) => {
    const c = cands.get(pid);
    if (!c) throw new Error(`selection has unknown photo ${pid}`);
    const id = `p${String(i + 1).padStart(3, '0')}`;
    const src = join(STAGE, `${pid}.webp`);
    writeFileSync(join(OUT, `${id}.webp`), readFileSync(src));
    bytes += statSync(src).size;
    lines.push(
      `  { id: '${id}', file: require('../../assets/photos/${id}.webp'), photographer: ${JSON.stringify(c.photographer)}, photographerUrl: ${JSON.stringify(c.photographerUrl)}, pexelsUrl: ${JSON.stringify(c.pexelsUrl)}, theme: '${c.theme}' },`,
    );
  });
  writeFileSync(
    MANIFEST,
    `// Generated by scripts/fetch-photos.ts build. Do not edit by hand.
// Photos from Pexels (https://www.pexels.com), credited in Settings → Photo credits.

export type PhotoTheme = 'animals' | 'sweets' | 'flowers' | 'beach' | 'mountains' | 'colorful';

export type Photo = {
  id: string;
  file: number;
  photographer: string;
  photographerUrl: string;
  pexelsUrl: string;
  theme: PhotoTheme;
};

export const PHOTOS: readonly Photo[] = [
${lines.join('\n')}
];
`,
  );
  console.log(`${order.length} photos, ${(bytes / 1024 / 1024).toFixed(2)} MB → assets/photos, manifest → src/photos/manifest.ts`);
}

const cmd = process.argv[2] ?? 'fetch';
if (cmd === 'fetch') {
  const perTheme = Number(process.argv[3] ?? 28);
  fetchCandidates(perTheme).catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
} else if (cmd === 'sheets') contactSheets();
else if (cmd === 'shrink')
  shrink().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
else if (cmd === 'build') build();
else {
  console.error(`unknown command ${cmd} (fetch | sheets | build)`);
  process.exit(1);
}
