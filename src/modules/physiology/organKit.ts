// Parts of the Z-Anatomy systems drawn on their own for the physiology screens:
// put into groups (e.g. "stomach", "left lung", "frontal lobe"), recoloured, and
// animated in the vertex shader (scale about a pivot, move, peristalsis wave),
// with a glow and a "dim the rest" effect per group. Still one draw call.
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Matrix4,
  MeshStandardMaterial,
  type Plane,
  Ray,
  Sphere,
  Vector3,
  Vector4,
  type Intersection,
  type Mesh,
  type Raycaster,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { SystemModel } from '../anatomy/atlasModel';

export const MAX_GROUPS = 16;

export interface OrganGroup {
  id: number;
  pieces: number[];
  box: Box3;
  center: Vector3;
  radius: number;
}

export interface OrganSubset {
  model: SystemModel;
  geometry: BufferGeometry;
  /** Model pieces that are drawn. */
  pieces: number[];
  /** Group id per model piece (-1 = not drawn). */
  groupOf: Int8Array;
  /** By group id (holes where a group has no parts). */
  groups: Array<OrganGroup | undefined>;
  bounds: Box3;
}

/** Group id for a part, or null to leave it out. `piece` indexes the model's part arrays (centre, size…). */
export type PickGroup = (name: string, tissue: string, piece: number) => number | null;

export function buildSubset(model: SystemModel, pick: PickGroup, colors: Partial<Record<number, string>> = {}): OrganSubset {
  const groupOf = new Int8Array(model.count).fill(-1);
  const pieces: number[] = [];
  for (let i = 0; i < model.count; i++) {
    const g = pick(model.names[model.name[i]], model.tissues[model.tissue[i]], i);
    if (g == null || g < 0 || g >= MAX_GROUPS) continue;
    groupOf[i] = g;
    pieces.push(i);
  }

  const source = model.geometry.getIndex()?.array;
  if (!source) throw new Error('model without index');
  let total = 0;
  for (const i of pieces) total += model.tc[i] * 3;
  const index = new Uint32Array(total);
  let o = 0;
  for (const i of pieces) {
    const from = model.t0[i] * 3;
    const to = from + model.tc[i] * 3;
    index.set(source.subarray(from, to), o);
    o += to - from;
  }

  const vertexCount = model.base.length / 3;
  const color = new Uint8Array(model.geometry.getAttribute('color').array as Uint8Array);
  const group = new Float32Array(vertexCount);
  const groups: Array<OrganGroup | undefined> = [];
  const bounds = new Box3();
  const c = new Color();
  const p = new Vector3();
  for (const i of pieces) {
    const g = groupOf[i];
    const v0 = model.v0[i];
    const v1 = v0 + model.vc[i];
    group.fill(g, v0, v1);
    const override = colors[g];
    if (override) {
      c.set(override);
      const rgb = [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
      for (let v = v0; v < v1; v++) color.set(rgb, v * 3);
    }
    let entry = groups[g];
    if (!entry) {
      entry = { id: g, pieces: [], box: new Box3(), center: new Vector3(), radius: 0 };
      groups[g] = entry;
    }
    entry.pieces.push(i);
    for (let v = v0; v < v1; v++) entry.box.expandByPoint(p.fromArray(model.base, v * 3));
  }
  for (const entry of groups) {
    if (!entry) continue;
    entry.box.getCenter(entry.center);
    entry.radius = entry.box.getSize(p).length() / 2;
    bounds.union(entry.box);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(model.base.slice(), 3)); // own copy: never exploded
  geometry.setAttribute('normal', model.geometry.getAttribute('normal'));
  geometry.setAttribute('color', new BufferAttribute(color, 3, true));
  geometry.setAttribute('aGroup', new BufferAttribute(group, 1));
  geometry.setIndex(new BufferAttribute(index, 1));
  const sphere = bounds.isEmpty() ? new Sphere(new Vector3(0, 1, 0), 1) : bounds.getBoundingSphere(new Sphere());
  sphere.radius *= 1.4; // room for animation
  geometry.boundingSphere = sphere;
  return { model, geometry, pieces, groupOf, groups, bounds };
}

/** Name → group id from an ordered list of [pattern, group] rules (first match wins). */
export function rules(list: Array<[RegExp, number]>, tissue?: (tissue: string) => number | null): PickGroup {
  return (name, t) => {
    for (const [pattern, g] of list) if (pattern.test(name)) return g;
    return tissue ? tissue(t) : null;
  };
}

// ---------------------------------------------------------------- material

const VERTEX_HEAD = /* glsl */ `
attribute float aGroup;
uniform vec3 uPivot[${MAX_GROUPS}];
uniform vec3 uScale[${MAX_GROUPS}];
uniform vec3 uOffset[${MAX_GROUPS}];
uniform float uGlow[${MAX_GROUPS}];
uniform float uFade[${MAX_GROUPS}];
uniform vec4 uWave; // group, y, amplitude, width
uniform float uSplit; // move the left and right halves apart (metres)
uniform vec4 uBeat; // group, split height, upper squeeze, lower squeeze (heartbeat)
varying float vGlow;
varying float vFade;
varying vec3 vOrganPos;
`;

const VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
int organGroup = int(aGroup + 0.5);
vec3 organPivot = uPivot[organGroup];
transformed = organPivot + (transformed - organPivot) * uScale[organGroup];
if (abs(aGroup - uBeat.x) < 0.5) {
  float upper = smoothstep(uBeat.y - 0.012, uBeat.y + 0.012, transformed.y);
  float squeeze = mix(uBeat.w, uBeat.z, upper);
  transformed = organPivot + (transformed - organPivot) * (1.0 - squeeze);
}
if (abs(aGroup - uWave.x) < 0.5) {
  float d = (transformed.y - uWave.y) / uWave.w;
  float bulge = uWave.z * exp(-d * d);
  transformed.xz = organPivot.xz + (transformed.xz - organPivot.xz) * (1.0 + bulge);
}
transformed += uOffset[organGroup];
transformed.x += sign(position.x) * uSplit;
vGlow = uGlow[organGroup];
vFade = uFade[organGroup];
vOrganPos = transformed;
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform vec3 uGlowColor;
uniform float uCut; // 1 = draw the inside (back faces) flat, so clipped organs look solid
uniform vec4 uKeep; // keep only what is inside this sphere (w = radius; 0 = keep all)
varying vec3 vOrganPos;
varying float vGlow;
varying float vFade;
`;

/**
 * Material for an OrganSubset with per-group animation. Change it only through
 * the methods (they write the shader uniforms), e.g. in useFrame.
 */
export class OrganLook {
  readonly material: MeshStandardMaterial;
  private readonly pivot = Array.from({ length: MAX_GROUPS }, () => new Vector3());
  private readonly scale = Array.from({ length: MAX_GROUPS }, () => new Vector3(1, 1, 1));
  private readonly offset = Array.from({ length: MAX_GROUPS }, () => new Vector3());
  private readonly glow = new Array<number>(MAX_GROUPS).fill(0);
  private readonly fade = new Array<number>(MAX_GROUPS).fill(0);
  private readonly wave = new Vector4(-1, 0, 0, 1);
  private readonly split = { value: 0 };
  private readonly beat = new Vector4(-1, 0, 0, 0);
  private readonly cut = { value: 0 };
  private readonly keep = new Vector4(0, 0, 0, 0);
  private readonly glowColor = new Color('#2fe6ff');

  constructor({ roughness = 0.55, sheen = false }: { roughness?: number; sheen?: boolean } = {}) {
    this.material = new MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0, side: DoubleSide });
    if (sheen) this.material.envMapIntensity = 1.25;
    this.material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
      shader.uniforms.uPivot = { value: this.pivot };
      shader.uniforms.uScale = { value: this.scale };
      shader.uniforms.uOffset = { value: this.offset };
      shader.uniforms.uGlow = { value: this.glow };
      shader.uniforms.uFade = { value: this.fade };
      shader.uniforms.uWave = { value: this.wave };
      shader.uniforms.uSplit = this.split;
      shader.uniforms.uBeat = { value: this.beat };
      shader.uniforms.uCut = this.cut;
      shader.uniforms.uKeep = { value: this.keep };
      shader.uniforms.uGlowColor = { value: this.glowColor };
      shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace('#include <begin_vertex>', VERTEX_BODY);
      shader.fragmentShader = (FRAGMENT_HEAD + shader.fragmentShader)
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          if (uKeep.w > 0.0 && distance(vOrganPos, uKeep.xyz) > uKeep.w) discard;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float organGrey = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(organGrey) * 0.42, vFade * 0.85);`,
        )
        .replace(
          '#include <tonemapping_fragment>',
          `if (uCut > 0.5 && !gl_FrontFacing) gl_FragColor.rgb = vColor * 0.6;
          #include <tonemapping_fragment>`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          totalEmissiveRadiance += uGlowColor * vGlow;`,
        );
    };
    this.material.customProgramCacheKey = () => 'organ-look-v1';
  }

  setPivot(group: number, at: Vector3): void {
    this.pivot[group].copy(at);
  }
  setScale(group: number, x: number, y = x, z = x): void {
    this.scale[group].set(x, y, z);
  }
  setOffset(group: number, x: number, y: number, z: number): void {
    this.offset[group].set(x, y, z);
  }
  setGlow(group: number, value: number): void {
    this.glow[group] = value;
  }
  setFade(group: number, value: number): void {
    this.fade[group] = value;
  }
  /** Move glow / fade a step towards a target (k = 0…1 per frame) for smooth changes. */
  easeGlow(group: number, target: number, k: number): void {
    this.glow[group] += (target - this.glow[group]) * k;
  }
  easeFade(group: number, target: number, k: number): void {
    this.fade[group] += (target - this.fade[group]) * k;
  }
  /** A ring-shaped bulge moving along y through one group (peristalsis). */
  setWave(group: number, y: number, amplitude: number, width: number): void {
    this.wave.set(group, y, amplitude, width);
  }
  setGlowColor(color: string): void {
    this.glowColor.set(color);
  }
  /** Heartbeat for one group: everything above `splitY` squeezes by `upper`, below by `lower` (0…0.1). */
  setBeat(group: number, splitY: number, upper: number, lower: number): void {
    this.beat.set(group, splitY, upper, lower);
  }
  /** Draw only what lies within `radius` of `center` (radius 0 = everything), e.g. vessel stumps around the heart. */
  setKeep(center: Vector3, radius: number): void {
    this.keep.set(center.x, center.y, center.z, radius);
  }
  /** Cut the organs with these planes (null = no cut). */
  setClipping(planes: Plane[] | null): void {
    this.material.clippingPlanes = planes;
  }
  /** Draw the inside of clipped organs flat (see clipping planes). */
  setCut(on: boolean): void {
    this.cut.value = on ? 1 : 0;
  }
  /** Move the left and right halves apart (e.g. the brain's hemispheres). */
  setSplit(metres: number): void {
    this.split.value = metres;
  }
  get splitAmount(): number {
    return this.split.value;
  }
  /** Where a point of a group is drawn (for labels and picking). */
  apply(group: number, point: Vector3): Vector3 {
    const pivot = this.pivot[group];
    const side = Math.sign(point.x);
    point.sub(pivot).multiply(this.scale[group]).add(pivot).add(this.offset[group]);
    point.x += side * this.split.value;
    return point;
  }
  dispose(): void {
    this.material.dispose();
  }
}

/** Ray picking for a subset that follows each group's scale and offset. */
export function createSubsetRaycast(subset: OrganSubset, look: OrganLook) {
  const { model } = subset;
  const inverse = new Matrix4();
  const ray = new Ray();
  const sphere = new Sphere();
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const hit = new Vector3();
  const best = new Vector3();
  const index = model.geometry.getIndex()?.array;
  return function raycast(this: Mesh, raycaster: Raycaster, intersects: Intersection[]) {
    if (!index) return;
    const pos = model.base;
    inverse.copy(this.matrixWorld).invert();
    ray.copy(raycaster.ray).applyMatrix4(inverse);
    let bestDistance = Infinity;
    let bestTriangle = -1;
    for (const i of subset.pieces) {
      const g = subset.groupOf[i];
      look.apply(g, sphere.center.fromArray(model.center, i * 3));
      sphere.radius = model.radius[i] * 1.15;
      if (!ray.intersectsSphere(sphere)) continue;
      const end = model.t0[i] + model.tc[i];
      for (let t = model.t0[i]; t < end; t++) {
        look.apply(g, a.fromArray(pos, index[t * 3] * 3));
        look.apply(g, b.fromArray(pos, index[t * 3 + 1] * 3));
        look.apply(g, c.fromArray(pos, index[t * 3 + 2] * 3));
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
