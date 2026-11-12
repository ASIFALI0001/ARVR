// Renders the card images (public/thumbs/*.webp) from the app's own 3D scenes,
// so every card shows the real content instead of clip-art.
//
//   npm run dev                       (in another terminal)
//   npm run thumbs                    (= node scripts/render-thumbs.mjs https://localhost:5173/)
//
// Uses the Chrome installed on this computer (playwright-core, no browser download).
// `?shot` hides the app's controls and 3D labels, so only the scene is captured.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const BASE = process.argv[2] ?? 'https://localhost:5173/';
const OUT = path.resolve('public/thumbs');
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((p) => fs.existsSync(p));

const WIDE = [720, 450]; // 16:10 feature cards
const SQUARE = [480, 480]; // tiles and list rows

// A tall render cropped to head and trunk fills a wide card better than a tiny whole body.
const TORSO = { viewport: [720, 1150], clip: { x: 0, y: 110, width: 720, height: 450 } };

const SHOTS = [
  { file: 'anatomy.webp', hash: '#/anatomy/atlas?preset=xray&shot', size: WIDE, ...TORSO },
  { file: 'atlas.webp', hash: '#/anatomy/atlas?sys=skeleton,organs&shot', size: WIDE, ...TORSO },
  { file: 'heart.webp', hash: '#/anatomy/heart?shot', size: SQUARE },
  { file: 'lungs.webp', hash: '#/anatomy/lungs?shot', size: SQUARE },
  { file: 'brain.webp', hash: '#/anatomy/brain?shot', size: SQUARE },
  { file: 'digestion.webp', hash: '#/anatomy/digestion?shot', size: SQUARE },
  { file: 'space.webp', hash: '#/space/solar?shot', size: WIDE },
  { file: 'solar.webp', hash: '#/space/solar?shot', size: WIDE },
  // ?cam=px,py,pz,tx,ty,tz frames a closer, more telling view than the screen's start view.
  { file: 'daynight.webp', hash: '#/space/daynight?shot&cam=-6,1.2,5.4,-6,0,0', size: SQUARE },
  { file: 'eclipses.webp', hash: '#/space/eclipses?shot&cam=-3,8,8,0.8,0,0', size: SQUARE },
  { file: 'stars.webp', hash: '#/space/stars?view=blackhole&shot&cam=0,3.2,10.5,0,0,0', size: SQUARE },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--ignore-certificate-errors'],
});
const only = process.argv[3]?.split(',');
for (const shot of SHOTS) {
  if (only && !only.some((o) => shot.file.startsWith(o))) continue;
  const [w, h] = shot.size;
  const [vw, vh] = shot.viewport ?? shot.size;
  const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2, ignoreHTTPSErrors: true });
  await page.goto(BASE + shot.hash, { waitUntil: 'load' });
  await sleep(1500); // let loading start
  await page.waitForFunction(() => !document.querySelector('.spinner') && !document.querySelector('.scene-progress.is-active'), null, { timeout: 120000 }).catch(() => {});
  await page.addStyleTag({ content: '.toast-host{display:none!important}' });
  await sleep(5000); // camera settles, textures in
  const png = await page.screenshot(shot.clip ? { clip: shot.clip } : {});
  const file = path.join(OUT, shot.file);
  await sharp(png).resize(w * 1.5, h * 1.5).webp({ quality: 82, effort: 6 }).toFile(file);
  console.log(`${shot.file}: ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
  await page.close();
}
await browser.close();
