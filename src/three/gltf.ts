// One shared glTF loader with the meshopt decoder (bundled WebAssembly, works offline).
// Loads are cached by URL, so React's use() gets the same promise on every render.
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

let loader: GLTFLoader | null = null;
const cache = new Map<string, Promise<GLTF>>();

export function loadGLTF(url: string): Promise<GLTF> {
  let promise = cache.get(url);
  if (!promise) {
    loader ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    promise = loader.loadAsync(url);
    promise.catch(() => cache.delete(url)); // try again next time
    cache.set(url, promise);
  }
  return promise;
}
