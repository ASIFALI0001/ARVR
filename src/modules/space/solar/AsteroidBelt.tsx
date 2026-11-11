import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ASTEROID_BELT, SECONDS_PER_YEAR_AT_1X } from './solarSystemData';
import { sim } from './simStore';
import { orbitalMeanMotionPerSecond } from './orbitalMath';
import { createRng } from '../../../three/random';
import { useQuality } from '../../../three/quality';

interface AsteroidBeltProps {
  scaleMode: 'visual' | 'true';
}

interface Asteroid {
  a: number;
  b: number;
  e: number;
  phase0: number;
  size: number;
  tilt: number;
  meanMotion: number;
}

// A ring of instanced asteroids between Mars and Jupiter (count depends on the
// quality tier). Each asteroid gets a slightly elliptical orbit at a random
// radius and phase (seeded, so the belt looks the same on every load) and moves
// at the Keplerian rate for its orbit. Period ≈ 4.5 years on average.
export function AsteroidBelt({ scaleMode }: AsteroidBeltProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const { asteroidCount } = useQuality();
  const frame = useRef({ dummy: new THREE.Object3D(), phases: new Float32Array(0), source: null as Asteroid[] | null });

  const { inner, outer } =
    scaleMode === 'true'
      ? { inner: ASTEROID_BELT.trueInner, outer: ASTEROID_BELT.trueOuter }
      : { inner: ASTEROID_BELT.visualInner, outer: ASTEROID_BELT.visualOuter };

  // Stable per-asteroid parameters.
  const asteroids = useMemo(() => {
    const rng = createRng(2024);
    const list: Asteroid[] = [];
    for (let i = 0; i < asteroidCount; i++) {
      const a = inner + rng() * (outer - inner);
      const e = rng() * 0.12;
      const phase0 = rng() * Math.PI * 2;
      const size = ASTEROID_BELT.minSize + rng() * (ASTEROID_BELT.maxSize - ASTEROID_BELT.minSize);
      const tilt = (rng() - 0.5) * 0.25;
      // Kepler's third law: T ∝ a^(3/2), with a converted back to AU (AU_UNIT = 8).
      const periodYears = Math.pow(a / 8, 1.5);
      list.push({
        a,
        b: a * Math.sqrt(1 - e * e),
        e,
        phase0,
        size,
        tilt,
        meanMotion: orbitalMeanMotionPerSecond(periodYears, SECONDS_PER_YEAR_AT_1X),
      });
    }
    return list;
  }, [inner, outer, asteroidCount]);

  useFrame((_state, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const f = frame.current;
    if (f.source !== asteroids) {
      f.phases = Float32Array.from(asteroids, (ast) => ast.phase0);
      f.source = asteroids;
    }
    const sizeScale = scaleMode === 'true' ? 1.4 : 1.0;
    for (let i = 0; i < asteroids.length; i++) {
      const ast = asteroids[i];
      const phase = (f.phases[i] += ast.meanMotion * sim.timeSpeed * delta);
      // Slight tilt for a 3D belt feel.
      f.dummy.position.set(ast.a * (Math.cos(phase) - ast.e), Math.sin(phase * 2.0) * ast.tilt, ast.b * Math.sin(phase));
      const rot = phase * 0.5;
      f.dummy.rotation.set(rot * 0.3, rot, rot * 0.2);
      f.dummy.scale.setScalar(ast.size * sizeScale);
      f.dummy.updateMatrix();
      mesh.setMatrixAt(i, f.dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      key={asteroids.length}
      ref={meshRef}
      args={[undefined, undefined, asteroids.length]}
      frustumCulled={false}
    >
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial color="#8a7a66" roughness={1} metalness={0.05} flatShading />
    </instancedMesh>
  );
}
