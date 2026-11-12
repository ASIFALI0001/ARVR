// Builds the printed AR cards and their tracking data for AR Marker mode:
//   1. renders each subject from the app itself (dev server, ?shot, transparent background),
//   2. lays it out on a 3:4 card: a dense non-repeating pattern (trackers need detail everywhere),
//      the render with a soft shadow, and a bold title band → public/markers/<id>.jpg (1800×2400,
//      about 300 dpi at 15 cm wide),
//   3. compiles each card (from a 600×800 copy) with MindAR's Compiler in headless Chrome →
//      public/markers/<id>.mind, and reports its features. For comparison, the old AR-Anatomy
//      brain.jpg has 29 tracking points and 219 full-size matching points; below 30 / 200 is weak.
//
//   npm run dev        (in another terminal)
//   npm run markers
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright-core';

const BASE = process.argv[2] ?? 'https://localhost:5173/';
const OUT = path.resolve('public/markers');
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
// Layout units: a 900×1200 card, drawn at 2× for print.
const W = 900;
const H = 1200;
const BAND = 250; // title band height
const PRINT = 2;
const TRACK = [600, 800]; // the size MindAR compiles

const CARDS = [
  { id: 'body', title: 'BODY', screen: 'Anatomy Atlas', hash: '#/anatomy/atlas?sys=skeleton,organs&shot', viewport: [620, 1000], theme: 'anatomy', seed: 11 },
  { id: 'heart', title: 'HEART', screen: 'Heart', hash: '#/anatomy/heart?shot', viewport: [820, 820], theme: 'anatomy', seed: 23 },
  { id: 'brain', title: 'BRAIN', screen: 'Brain', hash: '#/anatomy/brain?shot', viewport: [860, 760], theme: 'anatomy', seed: 37 },
  { id: 'solar', title: 'SOLAR SYSTEM', screen: 'Solar System', hash: '#/space/solar?shot&cam=0,13,24,0,0,0', viewport: [800, 800], theme: 'space', seed: 53, panel: true },
];

const THEMES = {
  anatomy: { ground: '#efe8e1', chips: ['#ff8d7a', '#8c241f', '#f4d2b0', '#9aa0a6', '#2a2c31', '#d9604c', '#c9b8a6', '#5b6068'], accent: '#ff8d7a' },
  space: { ground: '#0e1532', chips: ['#9db0ff', '#f2c35b', '#e86f5a', '#ffffff', '#5a6fd6', '#2b3a7a', '#c9d2ff', '#7a5cc9'], accent: '#9db0ff' },
};

/** Small repeatable random numbers. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A terrazzo pattern: hundreds of random chips, strokes and dots (rich, non-repeating detail). */
function patternSvg(theme, seed) {
  const r = rng(seed);
  const { ground, chips } = THEMES[theme];
  const pick = () => chips[Math.floor(r() * chips.length)];
  const parts = [`<rect width="${W}" height="${H}" fill="${ground}"/>`];
  for (let i = 0; i < 520; i++) {
    const x = r() * W;
    const y = r() * H;
    const s = 6 + r() ** 2 * 34;
    const kind = r();
    const fill = pick();
    const rot = Math.round(r() * 360);
    if (kind < 0.4) {
      // irregular chip
      const n = 4 + Math.floor(r() * 4);
      const pts = Array.from({ length: n }, (_, k) => {
        const a = (k / n) * Math.PI * 2 + r() * 0.6;
        const d = s * (0.55 + r() * 0.6);
        return `${(x + Math.cos(a) * d).toFixed(1)},${(y + Math.sin(a) * d).toFixed(1)}`;
      }).join(' ');
      parts.push(`<polygon points="${pts}" fill="${fill}"/>`);
    } else if (kind < 0.65) {
      parts.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(s * 0.45).toFixed(1)}" fill="${fill}"/>`);
    } else if (kind < 0.85) {
      parts.push(`<rect x="${(x - s / 2).toFixed(1)}" y="${(y - s / 6).toFixed(1)}" width="${s.toFixed(1)}" height="${(s / 3).toFixed(1)}" rx="2" fill="${fill}" transform="rotate(${rot} ${x.toFixed(1)} ${y.toFixed(1)})"/>`);
    } else {
      parts.push(`<path d="M${x.toFixed(1)},${y.toFixed(1)} q${(r() * 40 - 20).toFixed(1)},${(r() * 40 - 20).toFixed(1)} ${(r() * 60 - 30).toFixed(1)},${(r() * 60 - 30).toFixed(1)}" stroke="${fill}" stroke-width="${(2 + r() * 4).toFixed(1)}" fill="none" stroke-linecap="round"/>`);
    }
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W * PRINT}" height="${H * PRINT}" viewBox="0 0 ${W} ${H}">${parts.join('')}</svg>`);
}

/** The title band: dark, with a big title, a hint line and a few marks that make each card unique. */
function bandSvg(card, seed) {
  const r = rng(seed * 7 + 1);
  const { accent } = THEMES[card.theme];
  const size = card.title.length > 8 ? 78 : 128;
  const marks = Array.from({ length: card.title.length > 8 ? 5 : 7 }, (_, i) => {
    const x = 40 + i * 26 + r() * 8;
    const h = 18 + r() * 52;
    return `<rect x="${x.toFixed(1)}" y="${(H - BAND + 40 + (70 - h)).toFixed(1)}" width="14" height="${h.toFixed(1)}" rx="3" fill="${i % 2 ? accent : '#f2f3f5'}"/>`;
  }).join('');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W * PRINT}" height="${H * PRINT}" viewBox="0 0 ${W} ${H}">
    <rect x="0" y="${H - BAND}" width="${W}" height="${BAND}" fill="#111317"/>
    <rect x="0" y="${H - BAND}" width="${W}" height="10" fill="${accent}"/>
    ${marks}
    <text x="${W - 40}" y="${H - BAND + 132}" text-anchor="end" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-weight="900" font-size="${size}" letter-spacing="4" fill="#f2f3f5">${card.title}</text>
    <text x="${W - 40}" y="${H - 52}" text-anchor="end" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-weight="600" font-size="30" fill="#a4aab5">EduXR · ${card.screen} → AR Marker</text>
  </svg>`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--ignore-certificate-errors'],
});

// 1 + 2. Render each subject and lay out its card.
fs.mkdirSync(OUT, { recursive: true });
for (const card of CARDS) {
  const ctx = await browser.newContext({ viewport: { width: card.viewport[0], height: card.viewport[1] }, deviceScaleFactor: 2, ignoreHTTPSErrors: true });
  const page = await ctx.newPage();
  await page.goto(BASE + card.hash, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.querySelector('.spinner'), null, { timeout: 120000 }).catch(() => {});
  await sleep(6000);
  const transparent = card.theme === 'anatomy';
  if (transparent) {
    await page.addStyleTag({ content: 'html,body,#root,.module,.module__stage,.xr-viewer{background:transparent!important}' });
    await sleep(500);
  }
  const shot = await page.screenshot({ omitBackground: transparent });
  await ctx.close();

  const layers = [];
  if (card.panel) {
    // A framed window onto the render (a dark render would otherwise cover the whole card).
    const size = 740 * PRINT;
    const radius = 36 * PRINT;
    const mask = Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="#fff"/></svg>`);
    const framed = await sharp(shot).resize(size, size, { fit: 'cover' }).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
    const border = Buffer.from(`<svg width="${size + 24}" height="${size + 24}"><rect width="${size + 24}" height="${size + 24}" rx="${radius + 12}" fill="${THEMES[card.theme].accent}"/></svg>`);
    const left = Math.round((W * PRINT - size) / 2);
    const top = Math.round(((H - BAND) * PRINT - size) / 2);
    layers.push({ input: border, left: left - 12, top: top - 12 }, { input: framed, left, top });
  } else {
    const area = { width: (W - 60) * PRINT, height: (H - BAND - 50) * PRINT };
    const subject = await sharp(shot).trim({ threshold: 1 }).resize(area.width, area.height, { fit: 'inside' }).png().toBuffer();
    const meta = await sharp(subject).metadata();
    const left = Math.round((W * PRINT - meta.width) / 2);
    const top = Math.round(25 * PRINT + (area.height - meta.height) / 2);
    if (transparent) {
      // Soft shadow under the render.
      const shadow = await sharp(subject).ensureAlpha().extractChannel('alpha').blur(14 * PRINT).linear(0.45, 0).toColourspace('b-w').toBuffer();
      const shadowRgba = await sharp({ create: { width: meta.width, height: meta.height, channels: 3, background: '#1a1410' } }).joinChannel(shadow).png().toBuffer();
      layers.push({ input: shadowRgba, left: left + 6 * PRINT, top: top + 16 * PRINT });
    }
    layers.push({ input: subject, left, top });
  }
  layers.push({ input: bandSvg(card, card.seed), left: 0, top: 0 });
  await sharp(patternSvg(card.theme, card.seed))
    .composite(layers)
    .jpeg({ quality: 86, mozjpeg: true })
    .toFile(path.join(OUT, `${card.id}.jpg`));
  console.log(`card ${card.id}.jpg`);
}

// 3. Compile each card with MindAR (one .mind file per card) and report its features.
const ctx = await browser.newContext({ ignoreHTTPSErrors: true });
const page = await ctx.newPage();
await page.goto(BASE, { waitUntil: 'load' });
const results = [];
for (const card of CARDS) {
  const small = await sharp(path.join(OUT, `${card.id}.jpg`)).resize(TRACK[0], TRACK[1]).jpeg({ quality: 92 }).toBuffer();
  const result = await page.evaluate(async (url) => {
    const { Compiler } = await import('/vendor/mind-ar-1.2.5/mindar-image.prod.js');
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
    const compiler = new Compiler();
    const [target] = await compiler.compileImageTargets([image], () => {});
    const bytes = compiler.exportData();
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return {
      matching: target.matchingData.reduce((sum, level) => sum + level.maximaPoints.length + level.minimaPoints.length, 0),
      matchingTop: target.matchingData[0].maximaPoints.length + target.matchingData[0].minimaPoints.length,
      tracking: target.trackingData.map((level) => level.points.length),
      base64: btoa(binary),
    };
  }, `data:image/jpeg;base64,${small.toString('base64')}`);
  fs.writeFileSync(path.join(OUT, `${card.id}.mind`), Buffer.from(result.base64, 'base64'));
  results.push({ id: card.id, ...result });
}
await browser.close();
fs.rmSync(path.join(OUT, 'targets.mind'), { force: true });

console.log('card     .mind     matching (all / full size)   tracking points per level');
for (const r of results) {
  const kb = (fs.statSync(path.join(OUT, `${r.id}.mind`)).size / 1024).toFixed(0);
  const weak = r.tracking[0] < 30 || r.matchingTop < 200;
  console.log(`${r.id.padEnd(8)} ${(kb + ' KB').padEnd(9)} ${String(r.matching).padStart(6)} / ${String(r.matchingTop).padEnd(18)} ${r.tracking.join(', ')}${weak ? '   <- weak' : ''}`);
}
