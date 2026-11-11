// Loads the Z-Anatomy part table (parts.json) and, on demand, one GLB per body
// system. Each GLB is a single merged mesh (one draw call); parts.json says which
// triangle / vertex range belongs to which named part. This file turns that into
// a coloured BufferGeometry plus fast part picking, highlighting and "explode".
import { useSyncExternalStore } from 'react';
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Matrix4,
  Ray,
  Sphere,
  Vector3,
  type Intersection,
  type Mesh,
  type Raycaster,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assetUrl } from '../../three/assets';
import { ANATOMY, type AnatomyEntry } from './anatomyData';
import { tissueDef, type SystemId } from './systems';

// ---------------------------------------------------------------- parts.json

/** [nameIndex, tissueIndex, firstTriangle, triangleCount, firstVertex, vertexCount, cx, cy, cz, radius] */
type PieceRow = [number, number, number, number, number, number, number, number, number, number];

export interface PartsSystem {
  file: string;
  triangles: number;
  vertices: number;
  bytes: number;
  errorMm: number;
  names: string[];
  pieces: PieceRow[];
}

export interface PartsFile {
  version: number;
  credit: string;
  tissues: string[];
  systems: Record<SystemId, PartsSystem>;
}

/** Dev only: `#/anatomy/atlas?models=ref` loads the unsimplified models (before/after checks). */
function modelBase(): string {
  if (import.meta.env.DEV && /[?&]models=ref\b/.test(location.hash)) return '/raw-models/_build/ref/';
  return assetUrl('models/anatomy/');
}

let partsPromise: Promise<PartsFile | null> | null = null;
let partsFailed = false;

/**
 * The part table (cached, so React's `use()` gets the same promise on every render).
 * Resolves to null when it cannot be loaded: the atlas then shows a simple fallback body.
 */
export function getParts(): Promise<PartsFile | null> {
  partsPromise ??= fetch(modelBase() + 'parts.json')
    .then((response) => {
      if (!response.ok) throw new Error(`parts.json: HTTP ${response.status}`);
      return response.json() as Promise<PartsFile>;
    })
    .catch((error: unknown) => {
      console.warn('Anatomy part table could not be loaded', error);
      partsFailed = true;
      return null;
    });
  return partsPromise;
}

/** After a failed load, try again the next time the atlas opens (e.g. back online). */
export function forgetFailedParts(): void {
  if (!partsFailed) return;
  partsFailed = false;
  partsPromise = null;
}

// ---------------------------------------------------------------- entries

const ENTRY_INDEX = new Map(ANATOMY.map((entry, i) => [entry, i]));

/** The info card for a part, if it has one. */
export function entryFor(system: SystemId, name: string, tissue: string): AnatomyEntry | null {
  for (const entry of ANATOMY) {
    if (entry.system !== system) continue;
    if (entry.tissue && entry.tissue !== tissue) continue;
    if (entry.match.test(name)) return entry;
  }
  return null;
}

/** Tissue of the first piece with this name (from the part table, no model needed). */
export function tissueOfName(parts: PartsFile, system: SystemId, name: string): string {
  const table = parts.systems[system];
  const nameIndex = table.names.indexOf(name);
  const row = table.pieces.find((p) => p[0] === nameIndex);
  return row ? parts.tissues[row[1]] : '';
}

// ---------------------------------------------------------------- models

export interface SystemModel {
  id: SystemId;
  geometry: BufferGeometry;
  /** Vertex positions without the explode offset. */
  base: Float32Array;
  names: string[];
  tissues: string[];
  count: number;
  name: Uint16Array;
  tissue: Uint8Array;
  t0: Uint32Array;
  tc: Uint32Array;
  v0: Uint32Array;
  vc: Uint32Array;
  center: Float32Array;
  radius: Float32Array;
  /** Current explode offset per piece. */
  offset: Float32Array;
  /** Index into ANATOMY per piece, or -1. */
  entry: Int16Array;
  piecesByName: Map<string, number[]>;
  /** Created on first use: shares the vertex buffers, draws only the highlighted parts. */
  highlight: BufferGeometry | null;
  /** Real bounds of the system (unexploded), for framing the camera. */
  bounds: Box3;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

async function loadSystem(id: SystemId): Promise<SystemModel> {
  const parts = await getParts();
  if (!parts) throw new Error('No anatomy part table');
  const table = parts.systems[id];
  const gltf = await loader.loadAsync(`${modelBase()}${table.file}?v=${parts.version}`);
  gltf.scene.updateMatrixWorld(true);
  let source: Mesh | null = null;
  gltf.scene.traverse((object) => {
    if (!source && (object as Mesh).isMesh) source = object as Mesh;
  });
  if (!source) throw new Error(`${table.file} has no mesh`);
  return buildModel(id, source, table, parts.tissues);
}

function buildModel(id: SystemId, source: Mesh, table: PartsSystem, tissues: string[]): SystemModel {
  const src = source.geometry;
  const index = src.getIndex();
  if (!index) throw new Error(`${table.file} has no index`);

  // Undo the quantization transform once, into plain float positions (needed for explode + picking).
  const position = src.getAttribute('position');
  const base = new Float32Array(position.count * 3);
  const bounds = new Box3();
  const v = new Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(source.matrixWorld);
    base[i * 3] = v.x;
    base[i * 3 + 1] = v.y;
    base[i * 3 + 2] = v.z;
    bounds.expandByPoint(v);
  }

  const n = table.pieces.length;
  const model: SystemModel = {
    id,
    geometry: new BufferGeometry(),
    base,
    names: table.names,
    tissues,
    count: n,
    name: new Uint16Array(n),
    tissue: new Uint8Array(n),
    t0: new Uint32Array(n),
    tc: new Uint32Array(n),
    v0: new Uint32Array(n),
    vc: new Uint32Array(n),
    center: new Float32Array(n * 3),
    radius: new Float32Array(n),
    offset: new Float32Array(n * 3),
    entry: new Int16Array(n).fill(-1),
    piecesByName: new Map(),
    highlight: null,
    bounds,
  };

  const colors = new Uint8Array(position.count * 3);
  const color = new Color();
  table.pieces.forEach((row, i) => {
    const [nameIndex, tissueIndex, t0, tc, v0, vc, cx, cy, cz, r] = row;
    model.name[i] = nameIndex;
    model.tissue[i] = tissueIndex;
    model.t0[i] = t0;
    model.tc[i] = tc;
    model.v0[i] = v0;
    model.vc[i] = vc;
    model.center.set([cx, cy, cz], i * 3);
    model.radius[i] = r;
    const name = table.names[nameIndex];
    const tissue = tissues[tissueIndex];
    const list = model.piecesByName.get(name);
    if (list) list.push(i);
    else model.piecesByName.set(name, [i]);
    const entry = entryFor(id, name, tissue);
    if (entry) model.entry[i] = ENTRY_INDEX.get(entry) ?? -1;

    // Vertex colours are linear (8 bits per channel is plenty for flat part colours).
    color.set(tissueDef(tissue).color);
    const rgb = [Math.round(color.r * 255), Math.round(color.g * 255), Math.round(color.b * 255)];
    for (let k = v0; k < v0 + vc; k++) colors.set(rgb, k * 3);
  });

  const geometry = model.geometry;
  geometry.setAttribute('position', new BufferAttribute(base.slice(), 3));
  geometry.setAttribute('normal', src.getAttribute('normal')); // uniform quantization scale: normals stay valid
  geometry.setAttribute('color', new BufferAttribute(colors, 3, true));
  geometry.setIndex(index);
  // Generous fixed bounds (covers the exploded organs too).
  geometry.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 1.7);
  geometry.boundingBox = new Box3(new Vector3(-1, -0.5, -1), new Vector3(1, 2.3, 1));
  return model;
}

// ---------------------------------------------------------------- store (load on first use)

export type LoadStatus = 'loading' | 'ready' | 'error';

export interface AtlasModels {
  status: Partial<Record<SystemId, LoadStatus>>;
  models: Partial<Record<SystemId, SystemModel>>;
}

let snapshot: AtlasModels = { status: {}, models: {} };
const listeners = new Set<() => void>();

function update(id: SystemId, status: LoadStatus, model?: SystemModel) {
  snapshot = {
    status: { ...snapshot.status, [id]: status },
    models: model ? { ...snapshot.models, [id]: model } : snapshot.models,
  };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAtlasModels(): AtlasModels {
  return useSyncExternalStore(subscribe, () => snapshot);
}

/** Starts loading a system (once). Models stay cached while the app is open. */
export function requestSystem(id: SystemId): void {
  const status = snapshot.status[id];
  if (status === 'loading' || status === 'ready') return;
  update(id, 'loading');
  loadSystem(id).then(
    (model) => update(id, 'ready', model),
    (error: unknown) => {
      console.error(`Anatomy model "${id}" failed to load`, error);
      update(id, 'error');
    },
  );
}

// ---------------------------------------------------------------- picking

/** The piece that owns a triangle (pieces are stored in triangle order). */
export function pieceAt(model: SystemModel, triangle: number): number {
  let lo = 0;
  let hi = model.count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (model.t0[mid] <= triangle) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * Raycast for one merged system mesh: test each part's bounding sphere first and
 * only the triangles of parts the ray passes through. Fast enough on phones for
 * ~150k triangles without building a BVH, and it follows the explode offsets.
 */
export function createPartRaycast(model: SystemModel) {
  const inverse = new Matrix4();
  const ray = new Ray();
  const sphere = new Sphere();
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const hit = new Vector3();
  const best = new Vector3();
  return function raycast(this: Mesh, raycaster: Raycaster, intersects: Intersection[]) {
    const pos = (this.geometry.getAttribute('position') as BufferAttribute).array as Float32Array;
    const index = this.geometry.getIndex()?.array;
    if (!index) return;
    inverse.copy(this.matrixWorld).invert();
    ray.copy(raycaster.ray).applyMatrix4(inverse);
    let bestDistance = Infinity;
    let bestTriangle = -1;
    for (let i = 0; i < model.count; i++) {
      sphere.center.set(
        model.center[i * 3] + model.offset[i * 3],
        model.center[i * 3 + 1] + model.offset[i * 3 + 1],
        model.center[i * 3 + 2] + model.offset[i * 3 + 2],
      );
      sphere.radius = model.radius[i];
      if (!ray.intersectsSphere(sphere)) continue;
      const end = model.t0[i] + model.tc[i];
      for (let t = model.t0[i]; t < end; t++) {
        a.fromArray(pos, index[t * 3] * 3);
        b.fromArray(pos, index[t * 3 + 1] * 3);
        c.fromArray(pos, index[t * 3 + 2] * 3);
        if (!ray.intersectTriangle(a, b, c, false, hit)) continue;
        const d = hit.distanceToSquared(ray.origin);
        if (d < bestDistance) {
          bestDistance = d;
          bestTriangle = t;
          best.copy(hit);
        }
      }
    }
    if (bestTriangle < 0) return;
    const point = best.clone().applyMatrix4(this.matrixWorld);
    const distance = raycaster.ray.origin.distanceTo(point);
    if (distance < raycaster.near || distance > raycaster.far) return;
    intersects.push({ distance, point, object: this, faceIndex: bestTriangle, face: null });
  };
}

// ---------------------------------------------------------------- selection groups

export type SelectionScope = 'entry' | 'part';

/** Pieces that light up for a selection: the whole card's structure, or just the named part. */
export function selectionPieces(model: SystemModel, name: string, scope: SelectionScope): number[] {
  const own = model.piecesByName.get(name) ?? [];
  if (scope === 'part' || own.length === 0) return own;
  const entryIndex = model.entry[own[0]];
  if (entryIndex < 0 || ANATOMY[entryIndex].single) return own;
  const pieces: number[] = [];
  for (let i = 0; i < model.count; i++) if (model.entry[i] === entryIndex) pieces.push(i);
  return pieces;
}

/** Bounding sphere of some pieces (with the current explode offsets). */
export function piecesSphere(model: SystemModel, pieces: number[], target = new Sphere()): Sphere {
  const box = new Box3();
  const p = new Vector3();
  for (const i of pieces) {
    p.set(
      model.center[i * 3] + model.offset[i * 3],
      model.center[i * 3 + 1] + model.offset[i * 3 + 1],
      model.center[i * 3 + 2] + model.offset[i * 3 + 2],
    );
    const r = model.radius[i];
    box.expandByPoint(p.clone().addScalar(-r));
    box.expandByPoint(p.clone().addScalar(r));
  }
  if (box.isEmpty()) return target.set(new Vector3(0, 0.9, 0), 0.9);
  box.getBoundingSphere(target);
  target.radius *= 0.75; // the box corners overestimate
  return target;
}

/** The highlight geometry of a model, showing exactly these pieces. */
export function highlightGeometry(model: SystemModel, pieces: number[]): BufferGeometry {
  let geometry = model.highlight;
  const source = model.geometry.getIndex();
  if (!source) return model.geometry;
  if (!geometry) {
    geometry = new BufferGeometry();
    geometry.setAttribute('position', model.geometry.getAttribute('position'));
    geometry.setAttribute('normal', model.geometry.getAttribute('normal'));
    const array = source.array instanceof Uint32Array ? new Uint32Array(source.count) : new Uint16Array(source.count);
    geometry.setIndex(new BufferAttribute(array, 1).setUsage(DynamicDrawUsage));
    geometry.boundingSphere = model.geometry.boundingSphere;
    model.highlight = geometry;
  }
  const target = geometry.getIndex() as BufferAttribute;
  const out = target.array as Uint16Array | Uint32Array;
  const src = source.array as Uint16Array | Uint32Array;
  let length = 0;
  for (const i of pieces) {
    const from = model.t0[i] * 3;
    const to = from + model.tc[i] * 3;
    out.set(src.subarray(from, to), length);
    length += to - from;
  }
  target.needsUpdate = true;
  geometry.setDrawRange(0, length);
  return geometry;
}

// ---------------------------------------------------------------- explode

/** Only the organs move apart. */
export const EXPLODING_SYSTEM: SystemId = 'organs';
const EXPLODE_CENTRE = [0, 1.12, 0.02];
const EXPLODE_SCALE = [1.6, 0.55, 2.2];

/** How far a piece centred at (cx, cy, cz) moves (0 = normal, 1 = fully apart): away from the middle of the trunk. */
export function explodeOffset(cx: number, cy: number, cz: number, amount: number, out: Vector3): Vector3 {
  return out.set(
    (cx - EXPLODE_CENTRE[0]) * EXPLODE_SCALE[0] * amount,
    (cy - EXPLODE_CENTRE[1]) * EXPLODE_SCALE[1] * amount,
    (cz - EXPLODE_CENTRE[2]) * EXPLODE_SCALE[2] * amount,
  );
}

export function applyExplode(model: SystemModel, amount: number): void {
  const attribute = model.geometry.getAttribute('position') as BufferAttribute;
  const pos = attribute.array as Float32Array;
  const o = new Vector3();
  for (let i = 0; i < model.count; i++) {
    explodeOffset(model.center[i * 3], model.center[i * 3 + 1], model.center[i * 3 + 2], amount, o);
    o.toArray(model.offset, i * 3);
    const start = model.v0[i] * 3;
    const end = start + model.vc[i] * 3;
    for (let k = start; k < end; k += 3) {
      pos[k] = model.base[k] + o.x;
      pos[k + 1] = model.base[k + 1] + o.y;
      pos[k + 2] = model.base[k + 2] + o.z;
    }
  }
  attribute.needsUpdate = true;
}
