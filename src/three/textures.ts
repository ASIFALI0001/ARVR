import { useTexture } from '@react-three/drei';
import { NoColorSpace, SRGBColorSpace, type Texture } from 'three';

/**
 * Load a set of textures by role, e.g. `useTextureSet({ map: a, bumpMap: b }, ['map'])`.
 * Keys listed in `srgbKeys` are colour images (sRGB); the rest (bump, normal, …)
 * stay linear. The colour space is set in drei's onLoad callback, before the
 * texture is uploaded to the GPU.
 */
export function useTextureSet<K extends string>(
  urls: Record<K, string>,
  srgbKeys: readonly NoInfer<K>[] = [],
  anisotropy = 4,
): Record<K, Texture> {
  const keys = Object.keys(urls) as K[];
  const onLoad = (loaded: Texture | Texture[]) => {
    // drei passes the textures as an array in the same order as Object.values(urls).
    const list = Array.isArray(loaded) ? loaded : [loaded];
    list.forEach((texture, i) => {
      const space = srgbKeys.includes(keys[i]) ? SRGBColorSpace : NoColorSpace;
      if (texture.colorSpace !== space || texture.anisotropy !== anisotropy) {
        texture.colorSpace = space;
        texture.anisotropy = anisotropy;
        texture.needsUpdate = true;
      }
    });
  };
  return useTexture(urls, onLoad as never) as unknown as Record<K, Texture>;
}
