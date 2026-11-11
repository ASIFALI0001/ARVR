import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { LIFE_STAGES } from './starLifeData';
import { Text3D } from '../../../three/Text3D';
import { createRng } from '../../../three/random';
import { useQuality } from '../../../three/quality';

// ------------------------- 3D representations -------------------------

function Nebula3D() {
  const { particleScale } = useQuality();
  // A diffuse cloud of particles in bluish/pinkish tones (two overlapping blobs).
  const { positions, colors } = useMemo(() => {
    const rng = createRng(31);
    const count = Math.round(2500 * particleScale);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const which = rng();
      const cx = which < 0.5 ? -2 : 2;
      const cy = which < 0.5 ? 1 : -1;
      const cz = which < 0.5 ? 0.5 : -0.5;
      const spread = 3.5;
      const x = cx + (rng() - 0.5) * spread;
      pos.set([x, cy + (rng() - 0.5) * spread, cz + (rng() - 0.5) * spread], i * 3);
      col.set(x < 0 ? [0.4, 0.3, 0.9] : [1.0, 0.4, 0.6], i * 3); // blue | pink
    }
    return { positions: pos, colors: col };
  }, [particleScale]);

  const ref = useRef<THREE.Points>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.05;
  });

  return (
    <points ref={ref} key={positions.length}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.18} sizeAttenuation vertexColors transparent opacity={0.55} depthWrite={false} />
    </points>
  );
}

function Protostar3D() {
  const coreRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  useFrame((state, delta) => {
    if (coreRef.current) coreRef.current.rotation.y += delta * 0.3;
    if (haloRef.current) haloRef.current.scale.setScalar(1 + Math.sin(state.clock.elapsedTime) * 0.05);
  });
  return (
    <group>
      <mesh ref={haloRef}>
        <sphereGeometry args={[1.8, 32, 32]} />
        <meshBasicMaterial color="#ff7a4a" transparent opacity={0.2} depthWrite={false} />
      </mesh>
      <mesh ref={coreRef}>
        <sphereGeometry args={[0.9, 32, 32]} />
        <meshBasicMaterial color="#ffae5a" toneMapped={false} />
      </mesh>
      {/* Accretion disk hint */}
      <mesh rotation={[Math.PI / 2.5, 0, 0]}>
        <ringGeometry args={[2.0, 3.5, 64]} />
        <meshBasicMaterial color="#ff9050" transparent opacity={0.35} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  );
}

function MainSequence3D() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.1;
  });
  return (
    <group>
      <mesh ref={ref}>
        <sphereGeometry args={[1.6, 48, 48]} />
        <meshBasicMaterial color="#fff3c4" toneMapped={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[2.0, 32, 32]} />
        <meshBasicMaterial color="#ffd966" transparent opacity={0.2} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      <pointLight position={[0, 0, 0]} intensity={2} distance={0} decay={0} color="#fff3c4" />
    </group>
  );
}

function RedGiant3D() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.05;
  });
  return (
    <group>
      <mesh ref={ref}>
        <sphereGeometry args={[3.5, 48, 48]} />
        <meshBasicMaterial color="#ff5a3a" toneMapped={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[4.2, 32, 32]} />
        <meshBasicMaterial color="#cc3300" transparent opacity={0.15} side={THREE.BackSide} depthWrite={false} />
      </mesh>
    </group>
  );
}

function PlanetaryNebula3D() {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.1;
  });
  // A glowing shell around a small core.
  return (
    <group ref={ref}>
      <mesh>
        <sphereGeometry args={[0.6, 32, 32]} />
        <meshBasicMaterial color="#cfe0ff" toneMapped={false} />
      </mesh>
      <mesh>
        <torusGeometry args={[2.5, 0.6, 24, 64]} />
        <meshBasicMaterial color="#5b9eff" transparent opacity={0.55} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.5, 0.6, 24, 64]} />
        <meshBasicMaterial color="#7fd3ff" transparent opacity={0.45} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <pointLight position={[0, 0, 0]} intensity={1.5} distance={0} decay={0} color="#cfe0ff" />
    </group>
  );
}

function WhiteDwarf3D() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.4;
  });
  return (
    <group>
      <mesh ref={ref}>
        <sphereGeometry args={[0.7, 32, 32]} />
        <meshBasicMaterial color="#e8efff" toneMapped={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[1.1, 24, 24]} />
        <meshBasicMaterial color="#9bb3ff" transparent opacity={0.2} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      <pointLight position={[0, 0, 0]} intensity={1.2} distance={0} decay={0} color="#e8efff" />
    </group>
  );
}

function Supernova3D() {
  const ref = useRef<THREE.Mesh>(null);
  const flashRef = useRef<THREE.Mesh>(null);
  useFrame((state, delta) => {
    const t = (state.clock.elapsedTime % 2.5) / 2.5;
    if (ref.current) {
      ref.current.rotation.y += delta * 0.5;
      ref.current.scale.setScalar(1 + t * 4);
      (ref.current.material as THREE.MeshBasicMaterial).opacity = 1 - t;
    }
    if (flashRef.current) {
      flashRef.current.scale.setScalar(0.5 + t * 6);
      (flashRef.current.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - t);
    }
  });
  return (
    <group>
      <mesh>
        <sphereGeometry args={[0.8, 32, 32]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>
      <mesh ref={flashRef}>
        <sphereGeometry args={[1.5, 32, 32]} />
        <meshBasicMaterial color="#ffe08a" transparent opacity={0.5} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      {/* Expanding shell */}
      <mesh ref={ref}>
        <sphereGeometry args={[1.2, 32, 32]} />
        <meshBasicMaterial color="#ff9050" transparent opacity={0.5} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      <pointLight position={[0, 0, 0]} intensity={3} distance={0} decay={0} color="#ffe08a" />
    </group>
  );
}

function NeutronStarBlackHole3D() {
  // Combines both outcomes: a tiny bright neutron-star-like core with two
  // beams, plus a small accretion-disk hint suggesting the black-hole path.
  const ref = useRef<THREE.Mesh>(null);
  const beamRef = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.z += delta * 2; // pulsar spinning
    if (beamRef.current) beamRef.current.rotation.z += delta * 2;
  });
  return (
    <group>
      {/* Tiny dense core */}
      <mesh ref={ref}>
        <sphereGeometry args={[0.5, 24, 24]} />
        <meshBasicMaterial color="#cfe0ff" toneMapped={false} />
      </mesh>
      {/* Pulsar beams */}
      <mesh ref={beamRef}>
        <cylinderGeometry args={[0.05, 0.05, 6, 8]} />
        <meshBasicMaterial color="#7fd3ff" transparent opacity={0.7} toneMapped={false} />
      </mesh>
      {/* Thin accretion-disk hint */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.0, 2.2, 64]} />
        <meshBasicMaterial color="#ff9050" transparent opacity={0.4} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <pointLight position={[0, 0, 0]} intensity={1} distance={0} decay={0} color="#cfe0ff" />
    </group>
  );
}

function StageRender({ stageId }: { stageId: string }) {
  switch (stageId) {
    case 'nebula': return <Nebula3D />;
    case 'protostar': return <Protostar3D />;
    case 'main_sequence': return <MainSequence3D />;
    case 'red_giant': return <RedGiant3D />;
    case 'planetary_nebula': return <PlanetaryNebula3D />;
    case 'white_dwarf': return <WhiteDwarf3D />;
    case 'supernova': return <Supernova3D />;
    case 'neutron_star': return <NeutronStarBlackHole3D />;
    default: return null;
  }
}

// ------------------------- Background stars -------------------------

function BackgroundStars() {
  const positions = useMemo(() => {
    const rng = createRng(41);
    const count = 2000;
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
      <pointsMaterial color="#ffffff" size={0.3} sizeAttenuation transparent opacity={0.7} />
    </points>
  );
}

interface Props {
  stageIndex: number;
}

export default function StarLifeCycle({ stageIndex }: Props) {
  const stage = LIFE_STAGES[stageIndex];
  return (
    <group>
      <BackgroundStars />
      <StageRender stageId={stage.id} />
      <Billboard position={[0, 4, 0]}>
        <Text3D fontSize={1.4} color="#ffe08a" anchorX="center" anchorY="bottom" outlineWidth={0.08} outlineColor="#000000">
          {stage.name}
        </Text3D>
      </Billboard>
    </group>
  );
}
