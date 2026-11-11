// Step 1 of the anatomy pipeline: inspect the raw Z-Anatomy downloads.
//
//   node scripts/inspect-models.mjs
//
// - Finds the Sketchfab "Original format" zips in raw-models/ (they contain
//   source/<Name>.zip) and extracts the OBJ + MTL to raw-models/_src/<system>/.
// - Streams every OBJ (they are hundreds of MB) and counts objects, materials,
//   triangles and the bounding box (units + up axis).
// - Writes raw-models/_build/inspect.json (details) and prints a summary table.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import AdmZip from 'adm-zip';
import { cleanPartName } from './lib/names.mjs';

const RAW = path.resolve('raw-models');
const SRC = path.join(RAW, '_src');
const BUILD = path.join(RAW, '_build');

// Inner source zip name → our system id.
const SYSTEM_BY_SOURCE = {
  'Arthrology.zip': 'arthrology',
  'Myology.zip': 'myology',
  'Neurology.zip': 'neurology',
  'Angiology.zip': 'angiology',
  'Splanchnology.zip': 'splanchnology',
  'Z-Anatomy-Layer1.zip': 'insertions',
};

function extractSources() {
  for (const file of fs.readdirSync(RAW).filter((f) => f.endsWith('.zip'))) {
    const zip = new AdmZip(path.join(RAW, file));
    const inner = zip.getEntries().find((e) => /^source\/.+\.zip$/.test(e.entryName));
    if (!inner) continue; // a glTF download, not an "Original format" one
    const system = SYSTEM_BY_SOURCE[path.basename(inner.entryName)];
    if (!system) {
      console.warn(`? unknown source ${inner.entryName} in ${file}`);
      continue;
    }
    const outDir = path.join(SRC, system);
    if (fs.existsSync(outDir) && fs.readdirSync(outDir).some((f) => f.endsWith('.obj'))) continue;
    console.log(`extracting ${file} → _src/${system}/`);
    fs.mkdirSync(outDir, { recursive: true });
    new AdmZip(inner.getData()).extractAllTo(outDir, true);
  }
}

async function inspectObj(file) {
  const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  const materials = new Map();
  const objects = [];
  let current = null;
  let material = '(none)';
  let vertices = 0;
  let triangles = 0;
  for await (const line of rl) {
    if (line.startsWith('v ')) {
      const p = line.split(/\s+/);
      const x = +p[1], y = +p[2], z = +p[3];
      vertices++;
      if (x < box[0]) box[0] = x;
      if (y < box[1]) box[1] = y;
      if (z < box[2]) box[2] = z;
      if (x > box[3]) box[3] = x;
      if (y > box[4]) box[4] = y;
      if (z > box[5]) box[5] = z;
      if (current) {
        const b = current.box;
        if (x < b[0]) b[0] = x;
        if (y < b[1]) b[1] = y;
        if (z < b[2]) b[2] = z;
        if (x > b[3]) b[3] = x;
        if (y > b[4]) b[4] = y;
        if (z > b[5]) b[5] = z;
      }
    } else if (line.startsWith('f ')) {
      const n = line.trim().split(/\s+/).length - 1;
      const t = Math.max(0, n - 2);
      triangles += t;
      materials.set(material, (materials.get(material) ?? 0) + t);
      if (current) {
        current.tris += t;
        current.materials[material] = (current.materials[material] ?? 0) + t;
      }
    } else if (line.startsWith('o ') || line.startsWith('g ')) {
      const raw = line.slice(2).trim();
      current = { raw, name: cleanPartName(raw), tris: 0, materials: {}, box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] };
      objects.push(current);
    } else if (line.startsWith('usemtl ')) {
      material = line.slice(7).trim();
    }
  }
  return { vertices, triangles, box, materials: Object.fromEntries([...materials].sort((a, b) => b[1] - a[1])), objects };
}

fs.mkdirSync(BUILD, { recursive: true });
extractSources();

const report = {};
for (const system of Object.values(SYSTEM_BY_SOURCE)) {
  const dir = path.join(SRC, system);
  if (!fs.existsSync(dir)) {
    console.warn(`missing _src/${system} (download its "Original format" zip into raw-models/)`);
    continue;
  }
  const objFile = fs.readdirSync(dir).find((f) => f.endsWith('.obj'));
  const t0 = Date.now();
  const info = await inspectObj(path.join(dir, objFile));
  report[system] = { file: objFile, bytes: fs.statSync(path.join(dir, objFile)).size, ...info };
  console.log(`${system}: ${info.objects.length} objects, ${info.triangles} tris (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}

// Which named structures appear in more than one file (the layers are cumulative)?
const seen = new Map();
for (const [system, info] of Object.entries(report)) {
  for (const o of info.objects) {
    if (!seen.has(o.raw)) seen.set(o.raw, []);
    seen.get(o.raw).push(system);
  }
}
const shared = [...seen.values()].filter((s) => s.length > 1).length;

fs.writeFileSync(path.join(BUILD, 'inspect.json'), JSON.stringify(report, null, 1));

console.log('\n| System | OBJ size | Objects | Triangles | Vertices | Materials | Size X × Y × Z |');
console.log('|---|---|---|---|---|---|---|');
for (const [system, r] of Object.entries(report)) {
  const size = [r.box[3] - r.box[0], r.box[4] - r.box[1], r.box[5] - r.box[2]].map((v) => v.toFixed(3)).join(' × ');
  console.log(`| ${system} | ${(r.bytes / 1048576).toFixed(0)} MB | ${r.objects.length} | ${r.triangles.toLocaleString('en')} | ${r.vertices.toLocaleString('en')} | ${Object.keys(r.materials).length} | ${size} |`);
}
console.log(`\nunique object names: ${seen.size}; names that appear in 2+ files: ${shared}`);
for (const [system, r] of Object.entries(report)) {
  console.log(`\n${system} materials: ${Object.entries(r.materials).map(([m, t]) => `${m} ${t}`).join(', ')}`);
}
