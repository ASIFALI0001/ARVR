// AR Quick Look (iPhone): exports what the screen shows to a USDZ file on the
// phone itself, standing on the origin at its AR size. Quick Look ignores
// vertex colours, so vertex-coloured models are split into one mesh per colour.
// Labels, glows, see-through layers and particles are left out.
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Matrix3,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  NormalBlending,
  Scene,
  Vector3,
  type InstancedMesh,
  type Material,
  type MeshBasicMaterial,
} from 'three';
// The class itself: @react-three/xr's pointer events add members to the `three` export of
// Object3D only, which Group / Scene / Mesh (extending the class) do not get.
import type { Object3D } from 'three/src/core/Object3D.js';

type AnyMaterial = Material & Partial<MeshStandardMaterial & MeshBasicMaterial> & { isMeshStandardMaterial?: boolean; isMeshBasicMaterial?: boolean };

const firstMaterial = (mesh: Mesh) => (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as AnyMaterial | undefined;

/** Solid, visible meshes with a standard or basic material. */
function exportable(mesh: Mesh): boolean {
  if ((mesh as InstancedMesh).isInstancedMesh || 'text' in mesh) return false; // particles, 3D text
  const material = firstMaterial(mesh);
  if (!material || !material.visible || !material.colorWrite || material.opacity < 0.3) return false;
  if (material.blending !== NormalBlending) return false; // glows
  if (material.transparent && !material.depthWrite && !material.map) return false; // highlights, see-through overlays
  return !!(material.isMeshStandardMaterial || material.isMeshBasicMaterial) && mesh.geometry.getAttribute('position') != null;
}

function collectMeshes(root: Object3D): Mesh[] {
  const meshes: Mesh[] = [];
  const visit = (object: Object3D) => {
    if (!object.visible || object.userData.arExport === false) return;
    const mesh = object as unknown as Mesh;
    if (mesh.isMesh && exportable(mesh)) meshes.push(mesh);
    object.children.forEach(visit);
  };
  visit(root);
  return meshes;
}

interface Baked {
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array | null;
  index: Uint32Array;
}

/** Plain float copies of the geometry with `matrix` applied (works for quantized / interleaved data). */
function bake(source: BufferGeometry, matrix: Matrix4): Baked {
  const position = source.getAttribute('position');
  const count = position.count;
  const v = new Vector3();
  const out: Baked = { position: new Float32Array(count * 3), normal: new Float32Array(count * 3), uv: null, index: new Uint32Array(0) };
  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(matrix);
    out.position[i * 3] = v.x;
    out.position[i * 3 + 1] = v.y;
    out.position[i * 3 + 2] = v.z;
  }
  const index = source.getIndex();
  out.index = index ? Uint32Array.from({ length: index.count }, (_, k) => index.getX(k)) : Uint32Array.from({ length: count }, (_, k) => k);
  const normal = source.getAttribute('normal');
  if (normal) {
    const normalMatrix = new Matrix3().getNormalMatrix(matrix);
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize();
      out.normal[i * 3] = v.x;
      out.normal[i * 3 + 1] = v.y;
      out.normal[i * 3 + 2] = v.z;
    }
  } else {
    const helper = new BufferGeometry();
    helper.setAttribute('position', new BufferAttribute(out.position, 3));
    helper.setIndex(new BufferAttribute(out.index, 1));
    helper.computeVertexNormals();
    out.normal = helper.getAttribute('normal').array as Float32Array;
  }
  const uv = source.getAttribute('uv');
  if (uv) {
    out.uv = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      out.uv[i * 2] = uv.getX(i);
      out.uv[i * 2 + 1] = uv.getY(i);
    }
  }
  return out;
}

/** A geometry with only the vertices that `triangles` (vertex numbers, 3 per triangle) use. */
function compact(baked: Baked, triangles: ArrayLike<number>, remap: Int32Array): BufferGeometry {
  const used: number[] = [];
  const index = new Uint32Array(triangles.length);
  for (let i = 0; i < triangles.length; i++) {
    const vertex = triangles[i];
    let n = remap[vertex];
    if (n < 0) {
      n = remap[vertex] = used.length;
      used.push(vertex);
    }
    index[i] = n;
  }
  const position = new Float32Array(used.length * 3);
  const normal = new Float32Array(used.length * 3);
  const uv = baked.uv ? new Float32Array(used.length * 2) : null;
  used.forEach((vertex, j) => {
    position.set(baked.position.subarray(vertex * 3, vertex * 3 + 3), j * 3);
    normal.set(baked.normal.subarray(vertex * 3, vertex * 3 + 3), j * 3);
    if (uv && baked.uv) uv.set(baked.uv.subarray(vertex * 2, vertex * 2 + 2), j * 2);
    remap[vertex] = -1; // ready for the next part
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  if (uv) geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

/** One mesh per vertex colour (taken from each triangle's first vertex). */
function splitByColour(source: BufferGeometry, baked: Baked): Array<{ geometry: BufferGeometry; color: Color }> {
  const colors = source.getAttribute('color');
  const byColour = new Map<number, number[]>();
  for (let k = 0; k < baked.index.length; k += 3) {
    const a = baked.index[k];
    const key = (Math.round(colors.getX(a) * 255) << 16) | (Math.round(colors.getY(a) * 255) << 8) | Math.round(colors.getZ(a) * 255);
    let list = byColour.get(key);
    if (!list) byColour.set(key, (list = []));
    list.push(a, baked.index[k + 1], baked.index[k + 2]);
  }
  const remap = new Int32Array(baked.position.length / 3).fill(-1);
  return [...byColour].map(([key, triangles]) => ({
    geometry: compact(baked, triangles, remap),
    // Vertex colours are linear, like Color's working space.
    color: new Color(((key >> 16) & 255) / 255, ((key >> 8) & 255) / 255, (key & 255) / 255),
  }));
}

/** Quick Look only reads standard materials; basic (unlit) ones become self-lit. */
function standardFrom(source: AnyMaterial): MeshStandardMaterial {
  if (source.isMeshStandardMaterial) return source as MeshStandardMaterial;
  return new MeshStandardMaterial({
    color: source.color ?? new Color('#ffffff'),
    map: source.map ?? null,
    emissive: new Color('#ffffff'),
    emissiveMap: source.map ?? null,
    emissiveIntensity: source.map ? 1 : 0,
    roughness: 1,
    metalness: 0,
  });
}

/**
 * Exports the visible meshes under `root` (scaled by `scale`, moved by `offset`, in
 * root's own space) as USDZ and returns an object URL for an `<a rel="ar">` link.
 */
export async function exportUsdz(root: Object3D, scale: number, offset: Vector3): Promise<string> {
  const { USDZExporter } = await import('three/examples/jsm/exporters/USDZExporter.js');
  root.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(root.matrixWorld).invert();
  const place = new Matrix4().makeTranslation(offset.x, offset.y, offset.z).multiply(new Matrix4().makeScale(scale, scale, scale));
  const scene = new Scene();
  const madeMaterials = new Map<string, MeshStandardMaterial>();
  const material = (key: string, make: () => MeshStandardMaterial) => {
    let m = madeMaterials.get(key);
    if (!m) madeMaterials.set(key, (m = make()));
    return m;
  };

  for (const mesh of collectMeshes(root)) {
    const source = firstMaterial(mesh);
    if (!source) continue;
    const matrix = new Matrix4().multiplyMatrices(place, new Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld));
    const baked = bake(mesh.geometry, matrix);
    if (source.vertexColors && mesh.geometry.getAttribute('color')) {
      for (const part of splitByColour(mesh.geometry, baked)) {
        const key = `c${part.color.getHexString()}`;
        scene.add(new Mesh(part.geometry, material(key, () => new MeshStandardMaterial({ color: part.color, roughness: source.roughness ?? 0.6, metalness: 0 }))));
      }
    } else {
      const remap = new Int32Array(baked.position.length / 3).fill(-1);
      scene.add(new Mesh(compact(baked, baked.index, remap), source.isMeshStandardMaterial ? (source as MeshStandardMaterial) : material(source.uuid, () => standardFrom(source))));
    }
  }

  const exporter = new USDZExporter();
  const data = await exporter.parseAsync(scene as unknown as Parameters<typeof exporter.parseAsync>[0], { quickLookCompatible: true, maxTextureSize: 1024 });
  scene.traverse((object) => (object as Mesh).geometry?.dispose());
  madeMaterials.forEach((m) => m.dispose());
  return URL.createObjectURL(new Blob([data as BlobPart], { type: 'model/vnd.usdz+zip' }));
}
