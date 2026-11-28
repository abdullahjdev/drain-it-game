import puppeteer from 'puppeteer-core';
import { readFileSync, mkdirSync } from 'node:fs';
const [W, H, RAW, OUT, TAG] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4], process.argv[5], process.argv[6]];
mkdirSync(OUT, { recursive: true });
const SCREENS = [
  { file: '1-pour-4.png', caption: 'Drain the tank!', sub: 'Scoop colorful water into buckets', bg: ['#FF9FD2', '#C393FF'] },
  { file: '2-win.png', caption: 'Reveal beautiful photos', sub: 'A new picture behind every tank', bg: ['#FFC04D', '#FF7AA8'] },
  { file: '3-home.png', caption: 'Hundreds of levels', sub: 'From sunny meadows to sunset shores', bg: ['#7CC6FF', '#A56CFF'] },
  { file: '4-boosters.png', caption: 'Power-ups to help', sub: 'Extra buckets, freeze time, undo', bg: ['#62D86A', '#3AA7FF'] },
  { file: '5-album.png', caption: 'Collect them all', sub: 'Fill your photo album', bg: ['#FF8A2A', '#FF4F7B'] },
];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
const band = Math.round(H * 0.2);
const shotH = H - band - Math.round(H * 0.035);
const shotW = Math.round(shotH * (W / H));
for (const [i, s] of SCREENS.entries()) {
  const img = 'data:image/png;base64,' + readFileSync(`${RAW}/${s.file}`).toString('base64');
  const k = W / 1290;
  await page.setContent(`<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600;700&display=block" rel="stylesheet">
<style>
html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden}
body{background:linear-gradient(165deg,${s.bg[0]} 0%,${s.bg[1]} 100%);font-family:'Fredoka',sans-serif;position:relative}
.dots{position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.22) ${9 * k}px,transparent ${10 * k}px);background-size:${120 * k}px ${120 * k}px;opacity:.6}
.band{position:absolute;top:0;left:0;right:0;height:${band}px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 ${60 * k}px}
h1{margin:0;color:#fff;font-weight:700;font-size:${118 * k}px;line-height:1.05;
 text-shadow:0 ${5 * k}px 0 #D6B8FF,0 ${10 * k}px 0 #A56CFF,0 ${15 * k}px 0 #7A3FE0,0 ${20 * k}px 0 #5626A8,0 ${28 * k}px ${30 * k}px rgba(50,20,110,.45)}
p{margin:${34 * k}px 0 0;color:#fff;font-weight:600;font-size:${52 * k}px;text-shadow:0 ${3 * k}px 0 rgba(60,20,120,.35)}
.phone{position:absolute;left:${(W - shotW) / 2}px;top:${band}px;width:${shotW}px;height:${shotH}px;border-radius:${70 * k}px;
 border:${14 * k}px solid #fff;box-sizing:border-box;overflow:hidden;box-shadow:0 ${18 * k}px 0 rgba(86,38,168,.35),0 ${40 * k}px ${70 * k}px rgba(20,5,60,.35);background:#C393FF}
.phone img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}
</style></head><body><div class="dots"></div>
<div class="band"><h1>${s.caption}</h1><p>${s.sub}</p></div>
<div class="phone"><img src="${img}"></div></body></html>`, { waitUntil: 'load', timeout: 120000 });
  await page.evaluate(() => document.fonts.ready);
  const name = `${OUT}/${TAG}-${i + 1}-${s.caption.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, '')}.png`;
  await page.screenshot({ path: name, type: 'png' });
  console.log(name);
}
await browser.close();
