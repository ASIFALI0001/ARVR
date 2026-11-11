// Converts the original planet/sky textures in assets-src/textures into
// phone-friendly WebP files in public/textures.
//
//   npm run textures
//
// Rules (from the phone performance budget):
//   - max 2048 px wide for Earth (day map) and the starfield
//   - max 1024 px wide for everything else
//   - WebP, quality ~82 (bump maps 80); alpha is kept if the source has it
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const SRC = path.resolve('assets-src/textures');
const OUT = path.resolve('public/textures');

// Files that are not used by the app are skipped.
const SKIP = new Set(['earth_specular.jpg']);
// Per-file max width (default 1024).
const MAX_WIDTH = { 'earth.jpg': 2048, 'starfield.png': 2048 };

fs.mkdirSync(OUT, { recursive: true });
let totalIn = 0;
let totalOut = 0;
for (const file of fs.readdirSync(SRC).sort()) {
  if (!/\.(jpe?g|png)$/i.test(file) || SKIP.has(file)) continue;
  const input = path.join(SRC, file);
  const output = path.join(OUT, file.replace(/\.(jpe?g|png)$/i, '.webp'));
  const meta = await sharp(input).metadata();
  const maxWidth = MAX_WIDTH[file] ?? 1024;
  const isBump = /_bump\./.test(file);
  await sharp(input)
    .resize({ width: Math.min(maxWidth, meta.width), withoutEnlargement: true })
    .webp({ quality: isBump ? 80 : 82, alphaQuality: 90, effort: 5 })
    .toFile(output);
  const outMeta = await sharp(output).metadata();
  const inSize = fs.statSync(input).size;
  const outSize = fs.statSync(output).size;
  totalIn += inSize;
  totalOut += outSize;
  console.log(
    `${file.padEnd(22)} ${meta.width}x${meta.height} -> ${outMeta.width}x${outMeta.height}` +
      `  ${(inSize / 1024).toFixed(0).padStart(5)} KB -> ${(outSize / 1024).toFixed(0).padStart(4)} KB`,
  );
}
console.log(`total ${(totalIn / 1048576).toFixed(2)} MB -> ${(totalOut / 1048576).toFixed(2)} MB`);
