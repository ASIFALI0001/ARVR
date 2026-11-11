// Step 2 of the anatomy pipeline: build the phone-ready anatomy models.
//
//   node scripts/build-models.mjs                 → public/models/anatomy/<system>.glb + parts.json, docs/MODELS.md
//   node scripts/build-models.mjs --ref           → also unsimplified reference GLBs in raw-models/_build/ref/
//   node scripts/build-models.mjs --only=organs   → rebuild some systems (the others stay as they are)
//
// Needs the OBJ files in raw-models/_src/<source>/ (run `node scripts/inspect-models.mjs` first).
//
// What it does per system (see scripts/lib/systems.mjs for the rules):
//  1. Streams the OBJ and keeps every (object, material) pair as a "piece".
//  2. Drops structures an earlier system already has (the files repeat the skeleton) and exact duplicates.
//  3. Welds identical positions; vertices shared by two pieces (muscle ↔ tendon, bone ↔ suture) are locked
//     so the simplified pieces still meet without cracks.
//  4. Simplifies every piece with the same absolute error (meshoptimizer), searching for the largest
//     detail that still fits the triangle budget, so big and small parts keep the same quality.
//  5. Merges all pieces into ONE mesh (one draw call) and records each piece's triangle/vertex range,
//     name and tissue in parts.json (tap-to-identify, highlight, colours, search, explode).
//  6. Moves everything into app space (feet on y = 0, body centred on x/z, metres, +z = front, +x = body's left),
//     quantizes and meshopt-compresses the GLB. The app decodes it with three.js' bundled decoder (works offline).
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { Document, Logger, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { cleanPartName } from './lib/names.mjs';
import { RENAME, SYSTEMS, UNNAMED, tissueFor } from './lib/systems.mjs';

const args = process.argv.slice(2);
const WITH_REF = args.includes('--ref');
const ONLY = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');

const SRC = path.resolve('raw-models/_src');
const BUILD = path.resolve('raw-models/_build');
const OUT = path.resolve('public/models/anatomy');
const REF_OUT = path.join(BUILD, 'ref');
const PARTS_FILE = path.join(OUT, 'parts.json');
const CREDIT = 'Z-Anatomy (https://www.z-anatomy.com), CC BY-SA 4.0, based on BodyParts3D. Simplified and merged for EduXR.';

await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;

const inspect = JSON.parse(fs.readFileSync(path.join(BUILD, 'inspect.json'), 'utf8'));

// ---------------------------------------------------------------- helpers

class Grow {
  constructor(Type, capacity = 1024) {
    this.Type = Type;
    this.a = new Type(capacity);
    this.n = 0;
  }
  push3(x, y, z) {
    if (this.n + 3 > this.a.length) {
      const b = new this.Type(this.a.length * 2);
      b.set(this.a);
      this.a = b;
    }
    this.a[this.n] = x;
    this.a[this.n + 1] = y;
    this.a[this.n + 2] = z;
    this.n += 3;
  }
  slice() {
    return this.a.slice(0, this.n);
  }
}

const realName = (raw) => RENAME[raw] ?? cleanPartName(raw);
const materialBase = (material) => material.replace(/\.\d+$/, '');

function displayName(raw, systemId, material) {
  return realName(raw) || UNNAMED[tissueFor(systemId, '', material)] || 'Unnamed part';
}

const round = (v, d = 4) => Math.round(v * 10 ** d) / 10 ** d;
const mb = (bytes) => (bytes / 1048576).toFixed(2);

// ---------------------------------------------------------------- 1. parse

async function parseObj(file, keepMaterial) {
  const positions = new Grow(Float32Array, 1 << 20);
  const pieces = new Map();
  let objIndex = -1;
  let objRaw = '(none)';
  let material = '(none)';
  let piece = null;

  const select = () => {
    if (keepMaterial && !keepMaterial.test(material)) return null;
    const key = `${objIndex}\u0000${material}`;
    let p = pieces.get(key);
    if (!p) {
      p = { raw: objRaw, material, tris: new Grow(Uint32Array, 256) };
      pieces.set(key, p);
    }
    return p;
  };

  const rl = readline.createInterface({ input: fs.createReadStream(file, { highWaterMark: 1 << 20 }), crlfDelay: Infinity });
  for await (const line of rl) {
    const c0 = line.charCodeAt(0);
    const c1 = line.charCodeAt(1);
    if (c0 === 118 && c1 === 32) {
      // "v x y z"
      const p = line.split(/\s+/);
      positions.push3(+p[1], +p[2], +p[3]);
    } else if (c0 === 102 && c1 === 32) {
      // "f a/b/c d/e/f g/h/i ..." (fan-triangulated)
      if (!piece) continue;
      const p = line.split(/\s+/);
      const count = positions.n / 3;
      let first = -1;
      let prev = -1;
      for (let k = 1; k < p.length; k++) {
        const tok = p[k];
        if (!tok) continue;
        const slash = tok.indexOf('/');
        let v = parseInt(slash < 0 ? tok : tok.slice(0, slash), 10);
        v = v < 0 ? count + v : v - 1;
        if (first < 0) first = v;
        else if (prev < 0) prev = v;
        else {
          piece.tris.push3(first, prev, v);
          prev = v;
        }
      }
    } else if ((c0 === 111 || c0 === 103) && c1 === 32) {
      // "o name" / "g name"
      objIndex++;
      objRaw = line.slice(2).trim();
      piece = select();
    } else if (line.startsWith('usemtl ')) {
      material = line.slice(7).trim();
      piece = select();
    }
  }
  return { positions: positions.slice(), pieces: [...pieces.values()].filter((p) => p.tris.n > 0) };
}

// ---------------------------------------------------------------- 2. select

/**
 * "name|material" keys kept by the systems before `index`, computed from inspect.json (no parsing needed).
 * The material is part of the key so that e.g. a muscle's attachment patch (material Muscular_origin)
 * is not mistaken for the muscle itself (material Muscles) when both have the same name.
 */
function namesTakenBefore(index) {
  const taken = new Set();
  for (const sys of SYSTEMS.slice(0, index)) {
    for (const o of inspect[sys.source].objects) {
      const name = realName(o.raw);
      if (!name) continue;
      for (const m of Object.keys(o.materials)) {
        const kept = (!sys.keepMaterial || sys.keepMaterial.test(m)) && !sys.skip?.(name, m);
        if (kept) taken.add(`${name.toLowerCase()}|${materialBase(m)}`);
      }
    }
  }
  return taken;
}

// ---------------------------------------------------------------- 3. weld + localize

function prepare(sys, parsed, taken, origin) {
  const canon = MeshoptSimplifier.generatePositionRemap(parsed.positions, 3);
  const P = parsed.positions;
  const stats = { pieces: parsed.pieces.length, droppedShared: 0, droppedDuplicate: 0, sourceTris: 0 };

  // Canonical triangles, names, tissues, bounds; drop shared + duplicate pieces.
  const seen = new Set();
  const kept = [];
  for (const piece of parsed.pieces) {
    let name = displayName(piece.raw, sys.id, piece.material);
    const real = realName(piece.raw);
    if (real && taken.has(`${real.toLowerCase()}|${materialBase(piece.material)}`)) {
      stats.droppedShared++;
      continue;
    }
    if (sys.skip?.(name, piece.material)) continue;
    const src = piece.tris.a;
    const tris = new Uint32Array(piece.tris.n);
    let n = 0;
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let t = 0; t < piece.tris.n; t += 3) {
      const a = canon[src[t]];
      const b = canon[src[t + 1]];
      const c = canon[src[t + 2]];
      if (a === b || b === c || a === c) continue; // degenerate after welding
      tris[n++] = a;
      tris[n++] = b;
      tris[n++] = c;
      for (const v of [a, b, c]) {
        for (let k = 0; k < 3; k++) {
          const x = P[v * 3 + k];
          if (x < box[k]) box[k] = x;
          if (x > box[k + 3]) box[k + 3] = x;
        }
      }
    }
    if (n === 0) continue;
    // A midline structure (sternum, …) wrongly tagged with a side: drop the side.
    const cx = (box[0] + box[3]) / 2 - origin[0];
    if (/ \((left|right)\)$/.test(name) && Math.abs(cx) < 0.006 && box[0] - origin[0] < -0.01 && box[3] - origin[0] > 0.01) {
      name = name.replace(/ \((left|right)\)$/, '');
    }
    // Copies mirrored to the other side but not renamed: the body's left is +x.
    if (name.endsWith(' (right)') && cx > 0.02) name = name.replace(/ \(right\)$/, ' (left)');
    else if (name.endsWith(' (left)') && cx < -0.02) name = name.replace(/ \(left\)$/, ' (right)');
    if (sys.rename) name = sys.rename(name);
    const key = [name, n, ...box.map((x) => Math.round(x * 1000))].join('|'); // same shape twice (any material)
    if (seen.has(key)) {
      stats.droppedDuplicate++;
      continue;
    }
    seen.add(key);
    kept.push({ name, tissue: tissueFor(sys.id, name, piece.material), tris: tris.subarray(0, n) });
    stats.sourceTris += n / 3;
  }

  // Vertices used by more than one kept piece are locked during simplification.
  const owner = new Int32Array(P.length / 3).fill(-1);
  kept.forEach((piece, i) => {
    for (const v of piece.tris) {
      if (owner[v] === -1) owner[v] = i;
      else if (owner[v] !== i) owner[v] = -2;
    }
  });

  // Local, compact vertex arrays per piece (in app space).
  const localOf = new Int32Array(P.length / 3);
  const stamp = new Int32Array(P.length / 3).fill(-1);
  const locals = kept.map((piece, i) => {
    let count = 0;
    const indices = new Uint32Array(piece.tris.length);
    for (let k = 0; k < piece.tris.length; k++) {
      const v = piece.tris[k];
      if (stamp[v] !== i) {
        stamp[v] = i;
        localOf[v] = count++;
      }
      indices[k] = localOf[v];
    }
    const positions = new Float32Array(count * 3);
    const lock = new Uint8Array(count);
    for (const v of piece.tris) {
      const l = localOf[v];
      positions[l * 3] = P[v * 3] - origin[0];
      positions[l * 3 + 1] = P[v * 3 + 1] - origin[1];
      positions[l * 3 + 2] = P[v * 3 + 2] - origin[2];
      lock[l] = owner[v] === -2 ? 1 : 0;
    }
    return { name: piece.name, tissue: piece.tissue, indices, positions, lock };
  });
  locals.sort((a, b) => a.name.localeCompare(b.name) || a.tissue.localeCompare(b.tissue));
  return { locals, stats };
}

// ---------------------------------------------------------------- 4. simplify

const NO_ATTRIBUTES = new Float32Array(0);

function simplifyPiece(lp, error) {
  if (error <= 0) return lp.indices;
  const [out] = MeshoptSimplifier.simplifyWithAttributes(
    lp.indices, lp.positions, 3, NO_ATTRIBUTES, 0, [], lp.lock, 0, error, ['ErrorAbsolute'],
  );
  if (out.length > 0) return out;
  // Never lose a part completely: keep a tiny version instead.
  if (lp.indices.length <= 300) return lp.indices;
  return MeshoptSimplifier.simplify(lp.indices, lp.positions, 3, 120, 1, ['ErrorAbsolute'])[0];
}

const countTris = (locals, error) => locals.reduce((sum, lp) => sum + simplifyPiece(lp, error).length / 3, 0);

function findError(locals, budget) {
  const full = countTris(locals, 0);
  if (full <= budget) return { error: 0, tris: full };
  let lo = 1e-5; // metres
  let hi = 0.02;
  let best = { error: hi, tris: countTris(locals, hi) };
  for (let i = 0; i < 14; i++) {
    const mid = Math.sqrt(lo * hi);
    const tris = countTris(locals, mid);
    if (tris > budget) lo = mid;
    else {
      hi = mid;
      best = { error: mid, tris };
    }
    if (hi / lo < 1.03) break;
  }
  return best;
}

// ---------------------------------------------------------------- 5. merge

function computeNormals(pos, idx) {
  const n = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3;
    const b = idx[t + 1] * 3;
    const c = idx[t + 2] * 3;
    const abx = pos[b] - pos[a], aby = pos[b + 1] - pos[a + 1], abz = pos[b + 2] - pos[a + 2];
    const acx = pos[c] - pos[a], acy = pos[c + 1] - pos[a + 1], acz = pos[c + 2] - pos[a + 2];
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    for (const v of [a, b, c]) {
      n[v] += nx;
      n[v + 1] += ny;
      n[v + 2] += nz;
    }
  }
  for (let v = 0; v < n.length; v += 3) {
    const len = Math.hypot(n[v], n[v + 1], n[v + 2]);
    if (len > 0) {
      n[v] /= len;
      n[v + 1] /= len;
      n[v + 2] /= len;
    } else n[v + 1] = 1;
  }
  return n;
}

function assemble(locals, error, liftMm, tissues) {
  const built = locals.map((lp) => {
    const idx = Uint32Array.from(simplifyPiece(lp, error)); // reorderMesh works in place
    const [remap, unique] = MeshoptEncoder.reorderMesh(idx, true, true);
    const pos = new Float32Array(unique * 3);
    for (let v = 0; v < remap.length; v++) {
      const r = remap[v];
      if (r === 0xffffffff) continue;
      pos[r * 3] = lp.positions[v * 3];
      pos[r * 3 + 1] = lp.positions[v * 3 + 1];
      pos[r * 3 + 2] = lp.positions[v * 3 + 2];
    }
    const nrm = computeNormals(pos, idx);
    if (liftMm) for (let k = 0; k < pos.length; k++) pos[k] += (nrm[k] * liftMm) / 1000;
    return { lp, idx, pos, nrm };
  });

  const vertexCount = built.reduce((s, b) => s + b.pos.length / 3, 0);
  const triCount = built.reduce((s, b) => s + b.idx.length / 3, 0);
  const P = new Float32Array(vertexCount * 3);
  const N = new Float32Array(vertexCount * 3);
  const I = new Uint32Array(triCount * 3);
  const names = [...new Set(locals.map((lp) => lp.name))].sort((a, b) => a.localeCompare(b));
  const nameIndex = new Map(names.map((n, i) => [n, i]));
  const pieces = [];
  let v0 = 0;
  let t0 = 0;
  for (const b of built) {
    P.set(b.pos, v0 * 3);
    N.set(b.nrm, v0 * 3);
    for (let k = 0; k < b.idx.length; k++) I[t0 * 3 + k] = b.idx[k] + v0;
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let k = 0; k < b.pos.length; k += 3) {
      for (let a = 0; a < 3; a++) {
        if (b.pos[k + a] < box[a]) box[a] = b.pos[k + a];
        if (b.pos[k + a] > box[a + 3]) box[a + 3] = b.pos[k + a];
      }
    }
    const vc = b.pos.length / 3;
    const tc = b.idx.length / 3;
    if (!tissues.includes(b.lp.tissue)) tissues.push(b.lp.tissue);
    pieces.push([
      nameIndex.get(b.lp.name),
      tissues.indexOf(b.lp.tissue),
      t0, tc, v0, vc,
      round((box[0] + box[3]) / 2), round((box[1] + box[4]) / 2), round((box[2] + box[5]) / 2),
      round(Math.hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]) / 2),
    ]);
    v0 += vc;
    t0 += tc;
  }
  return { P, N, I, names, pieces, vertexCount, triCount };
}

// ---------------------------------------------------------------- 6. write

async function writeGlb(file, systemId, { P, N, I }) {
  const doc = new Document().setLogger(new Logger(Logger.Verbosity.WARN));
  doc.getRoot().getAsset().copyright = CREDIT;
  const buffer = doc.createBuffer();
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(P).setBuffer(buffer))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(I).setBuffer(buffer));
  const node = doc.createNode(systemId).setMesh(doc.createMesh(systemId).addPrimitive(prim));
  doc.getRoot().setDefaultScene(doc.createScene(systemId).addChild(node));
  // Quantize, then meshopt-compress. (gltf-transform's meshopt() would also reorder the
  // triangles, which breaks the per-part ranges, so each piece is reordered on its own above.)
  await doc.transform(quantize({ quantizePosition: 14, quantizeNormal: 8, pattern: /^(POSITION|NORMAL)$/ }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  await io.write(file, doc);
  return fs.statSync(file).size;
}

// ---------------------------------------------------------------- report (docs/MODELS.md)

function writeModelsDoc() {
  const parts = JSON.parse(fs.readFileSync(PARTS_FILE, 'utf8'));
  const rep = JSON.parse(fs.readFileSync(path.join(BUILD, 'build-report.json'), 'utf8'));
  const n = (v) => Math.round(v).toLocaleString('en');
  const sourceTotal = Object.values(inspect).reduce((s, r) => s + r.triangles, 0);
  const keptTotal = SYSTEMS.reduce((s, sys) => s + (rep[sys.id]?.sourceTris ?? 0), 0);
  const phoneTotal = SYSTEMS.reduce((s, sys) => s + (parts.systems[sys.id]?.triangles ?? 0), 0);
  const bytesTotal = SYSTEMS.reduce((s, sys) => s + (parts.systems[sys.id]?.bytes ?? 0), 0);
  const lines = [
    '# Anatomy models',
    '',
    '> Generated by `npm run models:build` (`scripts/build-models.mjs`). Do not edit by hand.',
    '',
    'The Anatomy Atlas uses the **Z-Anatomy** atlas (https://www.z-anatomy.com), **CC BY-SA 4.0**, which is based on BodyParts3D by the Database Center for Life Science (DBCLS). The files come from Z-Anatomy’s Sketchfab account as *Original format* downloads (OBJ + MTL), because these keep every part’s name (the glTF downloads from Sketchfab do not). The phone models in `public/models/anatomy/` are adaptations and stay under **CC BY-SA 4.0**.',
    '',
    '## 1. What the downloads contain',
    '',
    '| System | Source file | OBJ size | Objects | Triangles | Vertices | Materials | Size X × Y × Z (m) |',
    '|---|---|---|---|---|---|---|---|',
  ];
  for (const sys of SYSTEMS) {
    const r = inspect[sys.source];
    const size = [r.box[3] - r.box[0], r.box[4] - r.box[1], r.box[5] - r.box[2]].map((v) => v.toFixed(2)).join(' × ');
    lines.push(`| ${sys.id} | ${r.file} | ${(r.bytes / 1048576).toFixed(0)} MB | ${n(r.objects.length)} | ${n(r.triangles)} | ${n(r.vertices)} | ${Object.keys(r.materials).length} | ${size} |`);
  }
  lines.push(
    '',
    `- Units are metres (the body is 1.70 m tall), Y is up, the body faces +Z and its left side is +X.`,
    `- The files are cumulative: the skeleton (about 1 M triangles) is repeated in four of them. ${n(sourceTotal)} triangles were downloaded; ${n(keptTotal)} are unique structures.`,
    '- Every object has a name (2,500+ readable names after clean-up) and a material (bone, muscle, nerve, artery, …), which decides its colour in the app.',
    '',
    '## 2. What the build does',
    '',
    '1. Streams each OBJ and keeps every (object, material) pair as a *piece*.',
    '2. Cleans the names (`Parietal_bone.r_Generated_Mesh_From_X3D.642` → *Parietal bone (right)*), fixes typos, mirrored copies with the wrong side and midline bones tagged with a side.',
    '3. Drops structures an earlier system already has (system order: skeleton, muscles, nerves, vessels, organs, attachments) and exact duplicates.',
    '4. Welds identical vertices. Vertices shared by two pieces (muscle ↔ tendon, bone ↔ suture) are locked, so the simplified pieces still meet without cracks.',
    '5. Simplifies every piece with **the same absolute error** (meshoptimizer), searching for the smallest error that fits the triangle budget, so large and small parts keep the same quality.',
    '6. Merges each system into **one mesh (one draw call)** and writes each piece’s triangle/vertex range, name, tissue, centre and size to `parts.json` (tap-to-identify, highlight, colours, search, explode).',
    '7. Moves everything into app space (feet on y = 0, centred), quantizes (14-bit positions, 8-bit normals) and meshopt-compresses the GLB. The app decodes it with three.js’ bundled decoder, so it works offline.',
    '',
    '## 3. Result',
    '',
    '| System | Unique triangles | Phone triangles | Kept | Vertices | GLB | Max error | Named parts | Pieces |',
    '|---|---|---|---|---|---|---|---|---|',
  );
  for (const sys of SYSTEMS) {
    const p = parts.systems[sys.id];
    const r = rep[sys.id];
    if (!p || !r) continue;
    lines.push(
      `| ${sys.id} | ${n(r.sourceTris)} | ${n(p.triangles)} | ${((p.triangles / r.sourceTris) * 100).toFixed(1)} % | ${n(p.vertices)} | ${(p.bytes / 1048576).toFixed(2)} MB | ${p.errorMm} mm | ${n(p.names.length)} | ${n(p.pieces.length)} |`,
    );
  }
  lines.push(
    `| **all six** | ${n(keptTotal)} | **${n(phoneTotal)}** | ${((phoneTotal / keptTotal) * 100).toFixed(1)} % | | **${(bytesTotal / 1048576).toFixed(2)} MB** | | | |`,
    '',
    `Budgets: ≤ 150k triangles and ≤ 4 MB per system, ≤ 600k triangles with everything on → ${phoneTotal <= 600_000 && SYSTEMS.every((s) => (parts.systems[s.id]?.triangles ?? 0) <= 150_000 && (parts.systems[s.id]?.bytes ?? 0) <= 4 * 1048576) ? '**all met**' : '**NOT met**'}. \`parts.json\` is ${(fs.statSync(PARTS_FILE).size / 1024).toFixed(0)} KB (about a quarter of that over the network, gzip).`,
    '',
    'Before/after renders of every system (same camera, original vs phone model) are in `ARVR/screenshots/phase2/` (next to the repo folder). Make your own with `npm run models:build -- --ref` and open `#/anatomy/atlas?sys=muscles&models=ref` in `npm run dev`.',
    '',
    '## 4. Rebuild',
    '',
    '1. Download the six *Original format* zips from Z-Anatomy’s Sketchfab models into `raw-models/` (links in [AUDIT.md](AUDIT.md); the folder is git-ignored).',
    '2. `npm run models:inspect` — unzips the OBJ files to `raw-models/_src/` and writes `raw-models/_build/inspect.json`.',
    '3. `npm run models:build` — about 2 minutes; writes `public/models/anatomy/*.glb`, `parts.json` and this file. Add `-- --ref` for unsimplified reference models, `-- --only=organs` to rebuild one system.',
    '4. `npm run models:names` — lists every part in [anatomy-part-names.md](anatomy-part-names.md) and checks that every info card in `src/modules/anatomy/anatomyData.ts` still matches a part.',
    '',
    'Budgets and what each system keeps: `scripts/lib/systems.mjs`. Name clean-up: `scripts/lib/names.mjs`. Tissue colours: `src/modules/anatomy/systems.ts`.',
    '',
  );
  fs.writeFileSync(path.resolve('docs/MODELS.md'), lines.join('\n'));
  console.log('wrote docs/MODELS.md');
}

// ---------------------------------------------------------------- main

if (args.includes('--report-only')) {
  writeModelsDoc();
  process.exit(0);
}

fs.mkdirSync(OUT, { recursive: true });
if (WITH_REF) fs.mkdirSync(REF_OUT, { recursive: true });

// Same origin for every system: the skeleton's feet on y = 0, centred on x / z.
const sb = inspect[SYSTEMS[0].source].box;
const origin = [round((sb[0] + sb[3]) / 2), round(sb[1]), round((sb[2] + sb[5]) / 2)];

const previous = fs.existsSync(PARTS_FILE) ? JSON.parse(fs.readFileSync(PARTS_FILE, 'utf8')) : null;
const out = { version: Date.now(), credit: CREDIT, origin, tissues: [], systems: {} };
const refOut = { version: Date.now(), credit: CREDIT, origin, tissues: [], systems: {} };
const report = {};

for (const [index, sys] of SYSTEMS.entries()) {
  if (ONLY && !ONLY.includes(sys.id)) {
    if (previous?.systems[sys.id]) {
      // Keep the old build, re-indexing its tissues into the new table.
      const old = previous.systems[sys.id];
      out.systems[sys.id] = {
        ...old,
        pieces: old.pieces.map((p) => {
          const tissue = previous.tissues[p[1]];
          if (!out.tissues.includes(tissue)) out.tissues.push(tissue);
          return [p[0], out.tissues.indexOf(tissue), ...p.slice(2)];
        }),
      };
    }
    continue;
  }
  const dir = path.join(SRC, sys.source);
  const objFile = fs.readdirSync(dir).find((f) => f.endsWith('.obj'));
  let t = Date.now();
  const parsed = await parseObj(path.join(dir, objFile), sys.keepMaterial);
  console.log(`\n${sys.id}: parsed ${objFile} in ${((Date.now() - t) / 1000).toFixed(1)} s (${parsed.pieces.length} pieces)`);

  const { locals, stats } = prepare(sys, parsed, namesTakenBefore(index), origin);
  t = Date.now();
  const { error, tris } = findError(locals, sys.budget);
  if (args.includes('--debug')) {
    const rows = locals.map((lp) => ({ lp, out: simplifyPiece(lp, error).length / 3 })).sort((a, b) => b.out - a.out);
    for (const { lp, out: n } of rows.slice(0, 15)) {
      const locked = lp.lock.reduce((s, v) => s + v, 0);
      console.log(`    ${n} / ${lp.indices.length / 3} tris  locked ${locked}/${lp.lock.length}  ${lp.name} [${lp.tissue}]`);
    }
  }
  console.log(`  ${stats.sourceTris.toLocaleString('en')} tris → ${tris.toLocaleString('en')} (error ${(error * 1000).toFixed(2)} mm, search ${((Date.now() - t) / 1000).toFixed(1)} s)`);

  const final = assemble(locals, error, sys.liftMm, out.tissues);
  const bytes = await writeGlb(path.join(OUT, `${sys.id}.glb`), sys.id, final);
  out.systems[sys.id] = {
    file: `${sys.id}.glb`,
    triangles: final.triCount,
    vertices: final.vertexCount,
    bytes,
    errorMm: round(error * 1000, 2),
    names: final.names,
    pieces: final.pieces,
  };
  report[sys.id] = { ...stats, names: final.names.length, finalPieces: final.pieces.length, triangles: final.triCount, vertices: final.vertexCount, bytes, errorMm: round(error * 1000, 2) };
  console.log(`  ${sys.id}.glb: ${final.triCount.toLocaleString('en')} tris, ${final.vertexCount.toLocaleString('en')} verts, ${mb(bytes)} MB, ${final.names.length} names / ${final.pieces.length} pieces (dropped ${stats.droppedShared} shared + ${stats.droppedDuplicate} duplicates)`);

  if (WITH_REF) {
    const ref = assemble(locals, 0, sys.liftMm, refOut.tissues);
    const refBytes = await writeGlb(path.join(REF_OUT, `${sys.id}.glb`), sys.id, ref);
    refOut.systems[sys.id] = { file: `${sys.id}.glb`, triangles: ref.triCount, vertices: ref.vertexCount, bytes: refBytes, errorMm: 0, names: ref.names, pieces: ref.pieces };
    report[sys.id].refTriangles = ref.triCount;
    report[sys.id].refBytes = refBytes;
    console.log(`  reference: ${ref.triCount.toLocaleString('en')} tris, ${mb(refBytes)} MB`);
  }
}

fs.writeFileSync(PARTS_FILE, JSON.stringify(out));
if (WITH_REF) fs.writeFileSync(path.join(REF_OUT, 'parts.json'), JSON.stringify(refOut));
const REPORT_FILE = path.join(BUILD, 'build-report.json');
const oldReport = ONLY && fs.existsSync(REPORT_FILE) ? JSON.parse(fs.readFileSync(REPORT_FILE, 'utf8')) : {};
fs.writeFileSync(REPORT_FILE, JSON.stringify({ ...oldReport, ...report }, null, 1));
writeModelsDoc();

// ---------------------------------------------------------------- summary

const rows = SYSTEMS.map((s) => [s, out.systems[s.id]]).filter(([, r]) => r);
const total = rows.reduce((acc, [, r]) => ({ tris: acc.tris + r.triangles, bytes: acc.bytes + r.bytes }), { tris: 0, bytes: 0 });
console.log('\n| System | Triangles | Vertices | GLB | Error | Budget |');
console.log('|---|---|---|---|---|---|');
for (const [s, r] of rows) {
  const ok = r.triangles <= s.budget && r.bytes <= 4 * 1048576 ? 'ok' : 'OVER';
  console.log(`| ${s.id} | ${r.triangles.toLocaleString('en')} | ${r.vertices.toLocaleString('en')} | ${mb(r.bytes)} MB | ${r.errorMm} mm | ${ok} |`);
}
console.log(`| total | ${total.tris.toLocaleString('en')} | | ${mb(total.bytes)} MB | | ${total.tris <= 600_000 ? 'ok' : 'OVER'} |`);
console.log(`parts.json: ${(fs.statSync(PARTS_FILE).size / 1024).toFixed(0)} KB`);
