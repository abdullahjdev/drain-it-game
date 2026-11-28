import puppeteer from 'puppeteer-core';
import { readFileSync, mkdirSync } from 'node:fs';
const [W, H, OUT] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
mkdirSync(OUT, { recursive: true });
const P = JSON.parse(readFileSync(new URL('./.paths.json', import.meta.url), 'utf8'));
const URL = 'http://localhost:8081';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const d = new Date(); const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable', headless: true, args: ['--no-sandbox', '--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const text = () => page.evaluate(() => document.body.innerText);
async function waitFor(pred, ms = 60000) { const t = Date.now(); while (Date.now() - t < ms) { if (await pred()) return true; await sleep(150); } return false; }
async function seed(highest, starsUpTo, coins = 1240) {
  const stars = Object.fromEntries(Array.from({ length: starsUpTo }, (_, i) => [i + 1, i % 4 === 3 ? 2 : 3]));
  await page.evaluate((st) => { localStorage.clear(); localStorage.setItem('drainit:progress', JSON.stringify({ state: st, version: 1 })); }, {
    highestUnlocked: highest, stars, coins, launches: 9, lastOpenDay: today, daily: { streakDay: 4, lastClaimDate: today },
    bigTanksSeen: [6, 21, 51], boosters: { bucket: 0, freeze: 0, undo: 0 },
    flags: { seenTutorial: true, seenBucketHint: true, seenBoosterHint: true, freeBucketGiven: true, reviewAsked: true },
    settings: { sound: false, music: false, vibration: false },
  });
}
async function openLevel(id, slowmo = 1) {
  await page.goto(`${URL}/game?level=${id}${slowmo > 1 ? `&slowmo=${slowmo}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await waitFor(() => page.evaluate(() => !!document.querySelector('[aria-label="Tank"]')));
  await sleep(2600 * slowmo); // intro banner
}
async function cellXY(id, c) {
  const { cols, rows } = P[id];
  const t = await page.evaluate(() => { const r = document.querySelector('[aria-label="Tank"]').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const cell = Math.floor(Math.min(t.w / (cols + 1), t.h / (rows + 1)));
  const fx = t.x + (t.w - cell * (cols + 1)) / 2 + cell / 2, fy = t.y + (t.h - cell * (rows + 1)) / 2 + cell / 2;
  return [fx + ((c % cols) + 0.5) * cell, fy + (Math.floor(c / cols) + 0.5) * cell];
}
const tapCell = async (id, c) => { const [x, y] = await cellXY(id, c); await page.mouse.click(x, y); };
const clickLabelPrefix = (p) => page.evaluate((p) => { const el = [...document.querySelectorAll('[aria-label]')].find((e) => e.getAttribute('aria-label').startsWith(p)); el?.click(); return !!el; }, p);

await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 300000 });
await sleep(1500);

// 1. gameplay mid-pour (level 22, 8x12, 6 colors), animations 5x slower (web ?slowmo)
await seed(30, 29); await openLevel(22, 10);
await tapCell(22, P[22].path[0]);
await sleep(1500);
for (let i = 1; i <= 8; i++) await page.screenshot({ path: `${OUT}/1-pour-${i}.png`, optimizeForSpeed: true });

// 2. win card with a revealed photo (level 6: the puppy)
await seed(10, 9); await openLevel(6);
for (const c of P[6].path) { await tapCell(6, c); await sleep(5000); }
await waitFor(async () => (await text()).includes('Level Complete'), 20000);
await sleep(1400);
await page.screenshot({ path: `${OUT}/2-win.png` });

console.log('win card:', (await text()).includes('Level Complete'));
// 3. home map (ocean zone)
await seed(24, 23);
await page.goto(`${URL}/`, { waitUntil: 'domcontentloaded' });
await waitFor(async () => (await text()).includes('Play Level'));
await sleep(3500);
await page.screenshot({ path: `${OUT}/3-home.png` });

// 4. boosters in action (level 25: pour, +Bucket, Freeze)
await seed(30, 29); await openLevel(25);
await tapCell(25, P[25].path[0]); await sleep(6000);
await tapCell(25, P[25].path[1]); await sleep(6000);
await clickLabelPrefix('+Bucket'); await sleep(2500);
await clickLabelPrefix('Freeze'); await sleep(1500);
await page.screenshot({ path: `${OUT}/4-boosters.png` });

// 5. album (40 photos revealed)
await seed(41, 40);
await page.goto(`${URL}/album`, { waitUntil: 'domcontentloaded' });
await waitFor(async () => (await text()).includes('40/120'));
await sleep(2500);
await page.screenshot({ path: `${OUT}/5-album.png` });
await browser.close();
console.log('done', OUT);
