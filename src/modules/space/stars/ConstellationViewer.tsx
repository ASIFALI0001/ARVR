import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { CONSTELLATIONS, radecToVec3, type Constellation } from './constellationData';
import { Text3D } from '../../../three/Text3D';
import { createRng } from '../../../three/random';
import { useDisposable } from '../../../three/dispose';
import { haptic, isTap } from '../../../three/interaction';

interface Props {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

const SPHERE_RADIUS = 100;
// Invisible tap target around each star: real stars are only a few pixels wide on a phone.
const HIT_RADIUS = 4.5;

function radecToVec3Tuple(ra: number, dec: number): [number, number, number] {
  return radecToVec3(ra, dec, SPHERE_RADIUS);
}

// Background starfield: a dense scatter of small point stars.
function BackgroundStars() {
  const positions = useMemo(() => {
    const rng = createRng(17);
    const count = 3000;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      const r = SPHERE_RADIUS * 0.99;
      arr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      arr[i * 3 + 1] = r * Math.cos(phi);
      arr[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    return arr;
  }, []);

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#ffffff" size={0.4} sizeAttenuation transparent opacity={0.8} />
    </points>
  );
}

// One constellation's stars and lines.
function ConstellationMesh({
  data,
  selected,
  onSelect,
}: {
  data: Constellation;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const positions = useMemo(() => data.stars.map((s) => radecToVec3Tuple(s.ra, s.dec)), [data]);

  // Star sizes from magnitude: brighter stars (lower mag) are larger.
  const starSizes = useMemo(() => data.stars.map((s) => Math.max(0.6, 3.0 - s.mag * 0.7)), [data]);

  // Lines: a single BufferGeometry with all the line segments.
  const lineGeometry = useMemo(() => {
    const pts: number[] = [];
    for (const [a, b] of data.lines) pts.push(...positions[a], ...positions[b]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [data, positions]);
  useDisposable(lineGeometry);

  const select = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!isTap(e)) return;
    haptic();
    onSelect(data.id);
  };

  return (
    <group>
      {/* Lines */}
      <lineSegments geometry={lineGeometry}>
        <lineBasicMaterial color={selected ? '#ffe08a' : '#9bb3ff'} transparent opacity={selected ? 0.95 : 0.4} />
      </lineSegments>
      {/* Stars (small spheres) with a bigger invisible tap target each */}
      {positions.map((pos, i) => (
        <group key={i} position={pos}>
          <mesh>
            <sphereGeometry args={[starSizes[i] * 0.5, 12, 12]} />
            <meshBasicMaterial color={selected ? '#fff3c4' : '#ffffff'} toneMapped={false} />
          </mesh>
          <mesh
            onClick={select}
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              document.body.style.cursor = 'auto';
            }}
          >
            <sphereGeometry args={[HIT_RADIUS, 8, 8]} />
            <meshBasicMaterial visible={false} />
          </mesh>
        </group>
      ))}
      {/* Star names (only for the brightest when selected) */}
      {selected &&
        data.stars.map((s, i) =>
          s.mag < 2.5 ? (
            <Billboard key={`l-${i}`} position={positions[i]}>
              <Text3D
                position={[0, starSizes[i] * 0.5 + 0.8, 0]}
                fontSize={1.2}
                color="#cfe0ff"
                anchorX="center"
                anchorY="bottom"
                outlineWidth={0.08}
                outlineColor="#000000"
              >
                {s.name}
              </Text3D>
            </Billboard>
          ) : null,
        )}
      {/* Constellation name label at the centroid of its stars (also tappable) */}
      <ConstellationLabel data={data} positions={positions} selected={selected} onTap={select} />
    </group>
  );
}

function ConstellationLabel({
  data,
  positions,
  selected,
  onTap,
}: {
  data: Constellation;
  positions: [number, number, number][];
  selected: boolean;
  onTap: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const centroid = useMemo(() => {
    const c: [number, number, number] = [0, 0, 0];
    for (const p of positions) {
      c[0] += p[0];
      c[1] += p[1];
      c[2] += p[2];
    }
    // Push out to the sphere surface
    const len = Math.hypot(c[0], c[1], c[2]);
    const f = (SPHERE_RADIUS * 1.06) / len;
    return [c[0] * f, c[1] * f, c[2] * f] as [number, number, number];
  }, [positions]);

  return (
    <Billboard position={centroid}>
      <Text3D
        fontSize={selected ? 3.5 : 2.2}
        color={selected ? '#ffe08a' : '#9bb3ff'}
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.15}
        outlineColor="#000000"
        onClick={onTap}
      >
        {data.name}
      </Text3D>
    </Billboard>
  );
}

export default function ConstellationViewer({ selectedId, onSelect }: Props) {
  // Slowly rotate the celestial sphere for a gentle "sky moving" feel.
  const groupRef = useRef<THREE.Group>(null);
  useFrame((_state, delta) => {
    if (groupRef.current) groupRef.current.rotation.y += delta * 0.01;
  });

  return (
    <group ref={groupRef}>
      <BackgroundStars />
      {CONSTELLATIONS.map((c) => (
        <ConstellationMesh key={c.id} data={c} selected={selectedId === c.id} onSelect={onSelect} />
      ))}
    </group>
  );
}
