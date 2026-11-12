import { useMemo } from 'react';
import * as THREE from 'three';
import { createRng } from '../../../three/random';
import { textureUrl } from '../../../three/assets';
import { useTextureSet } from '../../../three/textures';
import { useDisposable } from '../../../three/dispose';
import { useQuality } from '../../../three/quality';

const STARFIELD = { map: textureUrl('starfield.webp') };

// A large inverted sphere with a Milky Way starfield texture, plus a field of
// bright point stars for depth (count depends on the quality tier).
export function Stars() {
  const { map } = useTextureSet(STARFIELD, ['map']);
  const { starCount } = useQuality();

  const pointGeometry = useMemo(() => {
    const rng = createRng(7);
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const radius = 400 + rng() * 400;
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = radius * Math.cos(phi);
      // Slight colour variation: white, blue-white, yellow-white
      const t = rng();
      if (t < 0.7) {
        colors.set([1, 1, 1], i * 3);
      } else if (t < 0.85) {
        colors.set([0.7, 0.8, 1], i * 3);
      } else {
        colors.set([1, 0.95, 0.7], i * 3);
      }
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geometry;
  }, [starCount]);
  useDisposable(pointGeometry);

  return (
    // Never part of an AR Quick Look export.
    <group userData={{ arExport: false }}>
      {/* Big sphere with the Milky Way background */}
      <mesh scale={[-1, 1, 1]}>
        <sphereGeometry args={[900, 64, 64]} />
        <meshBasicMaterial map={map} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      {/* Bright point stars */}
      <points geometry={pointGeometry}>
        <pointsMaterial vertexColors size={1.2} sizeAttenuation transparent depthWrite={false} />
      </points>
    </group>
  );
}
