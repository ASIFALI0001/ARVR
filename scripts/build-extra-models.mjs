// Builds the close-up models of the physiology screens (all CC BY 4.0, from Sketchfab):
//   raw-models/beating-heart.zip  (jalmer)   → public/models/extra/heart.glb    cut-open, animated heart
//   raw-models/neuron.zip         (Versal)   → public/models/extra/neuron.glb   neuron with a myelinated axon
//   raw-models/alveoli_model.zip  (odesypt)  → public/models/extra/alveoli.glb  air sacs with capillaries
//
//   npm run models:extra
//
// Converts old material formats, shrinks textures to 1024 px WebP, simplifies the
// alveoli (618k → ~60k triangles), puts everything in metres, and meshopt-compresses.
import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { center, dedup, flatten, join, meshopt, metalRough, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const RAW = path.resolve('raw-models');
const SRC = path.join(RAW, '_extra');
const OUT = path.resolve('public/models/extra');
fs.mkdirSync(OUT, { recursive: true });
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

function unzip(name) {
  const dir = path.join(SRC, name);
  if (!fs.existsSync(path.join(dir, 'scene.gltf'))) {
    fs.mkdirSync(dir, { recursive: true });
    new AdmZip(path.join(RAW, `${name}.zip`)).extractAllTo(dir, true);
  }
  return path.join(dir, 'scene.gltf');
}

const webp = textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 80 });
const compress = meshopt({ encoder: MeshoptEncoder, level: 'medium' });

/** Scale the whole scene by `factor` (on a new root node) so the model is in metres. */
function rescale(doc, factor) {
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const wrapper = doc.createNode('metres').setScale([factor, factor, factor]);
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    wrapper.addChild(child);
  }
  scene.addChild(wrapper);
}

async function write(doc, file, credit) {
  doc.getRoot().getAsset().copyright = credit;
  await io.write(path.join(OUT, file), doc);
  const bytes = fs.statSync(path.join(OUT, file)).size;
  const tris = doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((s, p) => s + (p.getIndices()?.getCount() ?? 0) / 3, 0);
  console.log(`${file}: ${Math.round(tris).toLocaleString('en')} triangles, ${(bytes / 1048576).toFixed(2)} MB`);
}

// ---------------------------------------------------------------- heart
{
  const doc = await io.read(unzip('beating-heart'));
  await doc.transform(metalRough(), dedup(), prune({ keepAttributes: false }), webp, compress);
  await write(doc, 'heart.glb', 'Beating-heart by jalmer (https://sketchfab.com/jalmer), CC BY 4.0. Textures resized, compressed.');
}

// ---------------------------------------------------------------- neuron
{
  const doc = await io.read(unzip('neuron'));
  const root = doc.getRoot();
  // Give the parts their own materials so they can be coloured: the cell (Object_13),
  // the six myelin sheaths and the small Schwann-cell nuclei on them.
  const cell = doc.createMaterial('neuron_cell');
  const myelin = doc.createMaterial('neuron_myelin');
  const nucleus = doc.createMaterial('neuron_nucleus');
  for (const mesh of root.listMeshes()) {
    const index = Number(mesh.getName().replace('Object_', ''));
    const material = index === 13 ? cell : index >= 6 && index <= 11 ? myelin : nucleus;
    for (const prim of mesh.listPrimitives()) prim.setMaterial(material);
  }
  await doc.transform(flatten(), join(), center({ pivot: 'center' }));
  rescale(doc, 0.42 / 8495); // the cell is 8,495 units long → 42 cm, a good size on screen and in AR
  await doc.transform(prune(), compress);
  await write(doc, 'neuron.glb', 'Neuron by Versal (https://sketchfab.com/versal), CC BY 4.0. Recoloured, compressed.');
}

// ---------------------------------------------------------------- alveoli
{
  const doc = await io.read(unzip('alveoli_model'));
  await doc.transform(
    dedup(),
    prune({ keepAttributes: false }),
    flatten(),
    join(),
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio: 0.1, error: 0.0015 }),
    center({ pivot: 'center' }),
  );
  rescale(doc, 0.15); // ±1 unit → about 30 cm across
  await doc.transform(prune(), webp, compress);
  await write(doc, 'alveoli.glb', 'Alveoli Model by odesypt (https://sketchfab.com/odesypt), CC BY 4.0. Simplified, compressed.');
}
