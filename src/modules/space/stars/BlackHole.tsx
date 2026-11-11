import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { Text3D } from '../../../three/Text3D';
import { createRng } from '../../../three/random';
import { useQuality } from '../../../three/quality';

// A black hole with a glowing accretion disk and a bright photon ring.
// Distances/sizes are stylised — we prioritise a clear visual over realism.

const EVENT_HORIZON = 1.0;
const PHOTON_RING = 1.5;
const DISK_INNER = 1.7;
const DISK_OUTER = 5.5;
const PARTICLE_COUNT = 2500;

interface Disk {
  positions: Float32Array;
  colors: Float32Array;
  radii: Float32Array;
  speeds: Float32Array;
  startAngles: Float32Array;
}

// A vertex-coloured points cloud: the hot inner disk is blue-white and the
// cooler outer disk orange/red, like real accretion-disk temperature gradients.
function AccretionDisk() {
  const { particleScale } = useQuality();
  const ref = useRef<THREE.Points>(null);
  const spin = useRef<{ source: Disk | null; angles: Float32Array }>({ source: null, angles: new Float32Array(0) });

  const disk = useMemo<Disk>(() => {
    const rng = createRng(11);
    const count = Math.round(PARTICLE_COUNT * particleScale);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const radii = new Float32Array(count);
    const speeds = new Float32Array(count);
    const startAngles = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      // Spread across an annulus in the XZ plane; the outer disk is thinner.
      const r = DISK_INNER + (DISK_OUTER - DISK_INNER) * Math.pow(rng(), 0.5);
      const angle = rng() * Math.PI * 2;
      const y = (rng() - 0.5) * 0.06 * (DISK_OUTER - r);
      positions.set([Math.cos(angle) * r, y, Math.sin(angle) * r], i * 3);
      radii[i] = r;
      startAngles[i] = angle;
      speeds[i] = 1.2 / Math.pow(r, 1.5); // Keplerian: inner disk spins faster
      const t = (r - DISK_INNER) / (DISK_OUTER - DISK_INNER); // 0 inner → 1 outer
      if (t < 0.25) {
        colors.set([1, 0.9, 1], i * 3); // white-blue
      } else if (t < 0.6) {
        const k = (t - 0.25) / 0.35;
        colors.set([1, 0.9 - k * 0.4, 1 - k * 0.95], i * 3);
      } else {
        const k = (t - 0.6) / 0.4;
        colors.set([1 - k * 0.3, 0.5 - k * 0.35, 0.05], i * 3);
      }
    }
    return { positions, colors, radii, speeds, startAngles };
  }, [particleScale]);

  useFrame((_, delta) => {
    const points = ref.current;
    if (!points) return;
    const s = spin.current;
    if (s.source !== disk) {
      s.angles = disk.startAngles.slice();
      s.source = disk;
    }
    const attr = points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < s.angles.length; i++) {
      const a = (s.angles[i] += disk.speeds[i] * delta);
      const r = disk.radii[i];
      arr[i * 3] = Math.cos(a) * r;
      arr[i * 3 + 2] = Math.sin(a) * r;
    }
    attr.needsUpdate = true;
  });

  return (
    <points ref={ref} key={disk.radii.length}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[disk.positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[disk.colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.1} sizeAttenuation vertexColors transparent opacity={0.95} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

// Photon ring — a thin bright ring at the photon sphere radius.
function PhotonRing() {
  return (
    <mesh rotation={[Math.PI / 2, 0, 0]}>
      <ringGeometry args={[PHOTON_RING - 0.05, PHOTON_RING + 0.05, 128]} />
      <meshBasicMaterial color="#ffe08a" side={THREE.DoubleSide} transparent opacity={0.85} toneMapped={false} />
    </mesh>
  );
}

// Event horizon — a black sphere.
function EventHorizon() {
  return (
    <mesh>
      <sphereGeometry args={[EVENT_HORIZON, 32, 32]} />
      <meshBasicMaterial color="#000000" />
    </mesh>
  );
}

// Background stars for context.
function BackgroundStars() {
  const positions = useMemo(() => {
    const rng = createRng(21);
    const count = 3000;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 80 + rng() * 20;
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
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
      <pointsMaterial color="#ffffff" size={0.35} sizeAttenuation transparent opacity={0.75} />
    </points>
  );
}

export default function BlackHole() {
  // Tilt the whole thing slightly so we look at the disk from above the plane.
  return (
    <group rotation={[Math.PI / 6, 0, 0]}>
      <BackgroundStars />
      <EventHorizon />
      <PhotonRing />
      <AccretionDisk />
      <Billboard position={[0, DISK_OUTER + 1.5, 0]}>
        <Text3D fontSize={0.9} color="#ffe08a" anchorX="center" anchorY="bottom" outlineWidth={0.05} outlineColor="#000000">
          Black Hole
        </Text3D>
      </Billboard>
    </group>
  );
}
