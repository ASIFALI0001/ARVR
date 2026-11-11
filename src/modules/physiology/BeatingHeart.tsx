import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { Text3D } from '../../three/Text3D';
import { createRng } from '../../three/random';
import { haptic, isTap } from '../../three/interaction';
import { BottomSheet } from '../../ui/BottomSheet';
import { Slider, Toggle } from '../../ui/controls';

// Heart beat rate in beats per minute.
export const DEFAULT_BPM = 70;

interface BeatingHeartProps {
  bpm: number;
  selectedPart: string | null;
  onSelectPart: (id: string | null) => void;
  exercise: boolean;
}

const PART_INFO: Record<string, { name: string; color: string; info: string; facts: string[] }> = {
  la: {
    name: 'Left Atrium',
    color: '#ff5a5a',
    info: 'The left atrium receives oxygen-rich blood from the lungs through the pulmonary veins and pumps it down into the left ventricle.',
    facts: ['Receives oxygenated blood from the lungs', 'Pumps blood to the left ventricle', 'One of the two upper chambers'],
  },
  ra: {
    name: 'Right Atrium',
    color: '#5a8aff',
    info: 'The right atrium receives oxygen-poor blood returning from the body through the vena cava and pumps it down into the right ventricle.',
    facts: ['Receives deoxygenated blood from the body', 'Pumps blood to the right ventricle', 'One of the two upper chambers'],
  },
  lv: {
    name: 'Left Ventricle',
    color: '#d62828',
    info: 'The left ventricle is the strongest chamber. It pumps oxygen-rich blood out through the aorta to the entire body. Its wall is the thickest.',
    facts: ['Thickest muscular wall', 'Pumps blood to the whole body', 'The strongest pump in the heart'],
  },
  rv: {
    name: 'Right Ventricle',
    color: '#5a7fd6',
    info: 'The right ventricle pumps oxygen-poor blood to the lungs through the pulmonary artery, where it picks up oxygen.',
    facts: ['Pumps blood to the lungs', 'Thinner wall than the left ventricle', 'Sends blood a short distance'],
  },
  valve: {
    name: 'Heart Valves',
    color: '#ffd966',
    info: 'Four valves keep blood flowing in one direction through the heart: the tricuspid, pulmonary, mitral, and aortic valves. They open and close with each beat.',
    facts: ['Four valves total', 'Prevent blood flowing backwards', 'Make the "lub-dub" sound of the heartbeat'],
  },
  aorta: {
    name: 'Aorta',
    color: '#ff6b6b',
    info: 'The aorta is the largest artery. It carries oxygen-rich blood from the left ventricle to the rest of the body.',
    facts: ['Largest artery in the body', 'About 3 cm wide', 'Carries oxygen-rich blood'],
  },
  vena_cava: {
    name: 'Vena Cava',
    color: '#7f9cff',
    info: 'The superior and inferior vena cava are the largest veins. They bring oxygen-poor blood from the body back into the right atrium.',
    facts: ['Largest veins in the body', 'Bring blood back to the heart', 'Empty into the right atrium'],
  },
};

const PARTICLE_COUNT = 300;

function BeatingHeartScene({ bpm, selectedPart, onSelectPart, exercise }: BeatingHeartProps) {
  const laRef = useRef<THREE.Mesh>(null);
  const raRef = useRef<THREE.Mesh>(null);
  const lvRef = useRef<THREE.Mesh>(null);
  const rvRef = useRef<THREE.Mesh>(null);
  const tRef = useRef(0);
  const particlesRef = useRef<THREE.Points>(null);
  const phasesRef = useRef<Float32Array | null>(null);

  // Blood-flow particles: half oxygenated (red), half deoxygenated (blue).
  const particles = useMemo(() => {
    const rng = createRng(5);
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const colors = new Float32Array(PARTICLE_COUNT * 3);
    const startPhases = new Float32Array(PARTICLE_COUNT);
    const deoxygenated = new Uint8Array(PARTICLE_COUNT);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      startPhases[i] = rng();
      deoxygenated[i] = i < PARTICLE_COUNT / 2 ? 0 : 1;
      colors.set(deoxygenated[i] ? [0.2, 0.4, 1] : [1, 0.2, 0.2], i * 3);
    }
    return { positions, colors, startPhases, deoxygenated };
  }, []);

  useFrame((_, delta) => {
    // Heartbeat: beat every (60/bpm) seconds.
    const beatDuration = 60 / bpm;
    tRef.current += delta;
    const cyclePos = (tRef.current % beatDuration) / beatDuration; // 0→1 each beat

    // Atria contract first (0→0.15), then ventricles (0.15→0.35), rest 0.35→1.
    let atrial = 0;
    let ventricular = 0;
    if (cyclePos < 0.15) atrial = Math.sin((cyclePos / 0.15) * Math.PI);
    else if (cyclePos < 0.35) ventricular = Math.sin(((cyclePos - 0.15) / 0.2) * Math.PI);

    laRef.current?.scale.setScalar(1 - atrial * 0.15);
    raRef.current?.scale.setScalar(1 - atrial * 0.15);
    lvRef.current?.scale.setScalar(1 - ventricular * 0.2);
    rvRef.current?.scale.setScalar(1 - ventricular * 0.2);

    // Blood flow paths:
    // Deoxygenated (blue): body → vena cava → RA → RV → lungs (top)
    // Oxygenated (red): lungs → LA → LV → aorta → body
    const points = particlesRef.current;
    if (!points) return;
    if (!phasesRef.current) phasesRef.current = particles.startPhases.slice();
    const phases = phasesRef.current;
    const attr = points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const speed = delta * 0.15 * (exercise ? 1.6 : 1);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = (phases[i] = (phases[i] + speed) % 1);
      let x = 0;
      let y = 0;
      let z = 0;
      if (particles.deoxygenated[i]) {
        if (p < 0.25) {
          y = 2.0 - p * 4 * 1.2; // descending vena cava
          x = -0.05;
          z = 0.5;
        } else if (p < 0.5) {
          const t = (p - 0.25) / 0.25; // through RA
          y = 0.8 + t * 0.3;
          x = 0.6;
          z = 0.3;
        } else if (p < 0.75) {
          const t = (p - 0.5) / 0.25; // through RV
          y = 0.3 - t * 0.5;
          x = 0.6;
          z = 0.3;
        } else {
          const t = (p - 0.75) / 0.25; // out to the lungs
          y = -0.2 + t * 1.5;
          x = 0.6 - t * 0.8;
          z = 0.3 - t * 0.3;
        }
      } else {
        if (p < 0.25) {
          y = 1.3 + p * 4 * 0.5; // from lungs to LA
          x = -0.6 + p * 4 * 0.3;
          z = 0.0;
        } else if (p < 0.5) {
          const t = (p - 0.25) / 0.25; // through LA
          y = 0.8 + t * 0.2;
          x = -0.6;
          z = 0.3;
        } else if (p < 0.75) {
          const t = (p - 0.5) / 0.25; // through LV
          y = 0.3 - t * 0.4;
          x = -0.6;
          z = 0.3;
        } else {
          const t = (p - 0.75) / 0.25; // up the aorta
          y = -0.1 + t * 2.0;
          x = 0.0;
          z = 0.5;
        }
      }
      attr.setXYZ(i, x, y, z);
    }
    attr.needsUpdate = true;
  });

  const chamberMat = (key: string, baseColor: string) => {
    const sel = selectedPart === key;
    return (
      <meshStandardMaterial
        color={sel ? '#ffffff' : baseColor}
        emissive={baseColor}
        emissiveIntensity={sel ? 0.5 : 0.15}
        roughness={0.5}
        transparent
        opacity={0.9}
      />
    );
  };

  // Tap handlers for every part (ignores drags that rotate the camera).
  const tapPart = (key: string) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!isTap(e)) return;
    haptic();
    onSelectPart(selectedPart === key ? null : key);
  };
  const hover = {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      document.body.style.cursor = 'auto';
    },
  };

  return (
    <group>
      {/* Left Atrium (top-left, oxygenated - red) */}
      <mesh ref={laRef} position={[-0.6, 0.9, 0.3]} onClick={tapPart('la')} {...hover}>
        <sphereGeometry args={[0.35, 24, 24]} />
        {chamberMat('la', '#ff5a5a')}
      </mesh>
      {/* Right Atrium (top-right, deoxygenated - blue) */}
      <mesh ref={raRef} position={[0.6, 0.9, 0.3]} onClick={tapPart('ra')} {...hover}>
        <sphereGeometry args={[0.35, 24, 24]} />
        {chamberMat('ra', '#5a8aff')}
      </mesh>
      {/* Left Ventricle (bottom-left, oxygenated - dark red, thick wall) */}
      <mesh ref={lvRef} position={[-0.5, -0.2, 0.3]} onClick={tapPart('lv')} {...hover}>
        <sphereGeometry args={[0.5, 24, 24]} />
        {chamberMat('lv', '#d62828')}
      </mesh>
      {/* Right Ventricle (bottom-right, deoxygenated - dark blue) */}
      <mesh ref={rvRef} position={[0.5, -0.2, 0.3]} onClick={tapPart('rv')} {...hover}>
        <sphereGeometry args={[0.42, 24, 24]} />
        {chamberMat('rv', '#1d3557')}
      </mesh>

      {/* Septum (wall between left and right) */}
      <mesh position={[0, 0.3, 0.2]}>
        <boxGeometry args={[0.06, 1.6, 0.3]} />
        <meshStandardMaterial color="#8a5a3a" roughness={0.7} transparent opacity={0.5} />
      </mesh>

      {/* Valves (between atria and ventricles) */}
      {[-0.5, 0.5].map((x) => (
        <mesh key={x} position={[x, 0.35, 0.3]} onClick={tapPart('valve')} {...hover}>
          <cylinderGeometry args={[0.15, 0.18, 0.06, 16]} />
          {chamberMat('valve', '#ffd966')}
        </mesh>
      ))}

      {/* Aorta (top, curving up) */}
      <mesh position={[0, 1.4, 0.5]} rotation={[0.2, 0, 0]} onClick={tapPart('aorta')} {...hover}>
        <cylinderGeometry args={[0.12, 0.12, 1.0, 16]} />
        {chamberMat('aorta', '#b51717')}
      </mesh>
      {/* Vena cava (top, on the right side) */}
      <mesh position={[0.6, 1.6, 0.4]} onClick={tapPart('vena_cava')} {...hover}>
        <cylinderGeometry args={[0.1, 0.1, 0.8, 16]} />
        {chamberMat('vena_cava', '#1d3557')}
      </mesh>

      {/* Blood flow particles */}
      <points ref={particlesRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[particles.positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[particles.colors, 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.08} sizeAttenuation vertexColors transparent opacity={0.95} depthWrite={false} />
      </points>

      {/* Labels */}
      <Billboard position={[-0.6, 1.4, 0.3]}>
        <Text3D fontSize={0.18} color="#ffaaaa" anchorX="center" anchorY="bottom" outlineWidth={0.012} outlineColor="#000000">
          Left Atrium
        </Text3D>
      </Billboard>
      <Billboard position={[0.6, 1.4, 0.3]}>
        <Text3D fontSize={0.18} color="#aabbff" anchorX="center" anchorY="bottom" outlineWidth={0.012} outlineColor="#000000">
          Right Atrium
        </Text3D>
      </Billboard>
      <Billboard position={[-0.5, -0.95, 0.3]}>
        <Text3D fontSize={0.18} color="#ffaaaa" anchorX="center" anchorY="bottom" outlineWidth={0.012} outlineColor="#000000">
          Left Ventricle
        </Text3D>
      </Billboard>
      <Billboard position={[0.5, -0.85, 0.3]}>
        <Text3D fontSize={0.18} color="#aabbff" anchorX="center" anchorY="bottom" outlineWidth={0.012} outlineColor="#000000">
          Right Ventricle
        </Text3D>
      </Billboard>
      <Billboard position={[0, 2.1, 0.5]}>
        <Text3D fontSize={0.16} color="#ff9090" anchorX="center" anchorY="bottom" outlineWidth={0.01} outlineColor="#000000">
          To body (aorta)
        </Text3D>
      </Billboard>
      <Billboard position={[0.6, 2.2, 0.4]}>
        <Text3D fontSize={0.16} color="#a0a0ff" anchorX="center" anchorY="bottom" outlineWidth={0.01} outlineColor="#000000">
          From body
        </Text3D>
      </Billboard>
    </group>
  );
}

/** 3D: the beating heart scene with its lights and camera controls. */
export default function BeatingHeart(props: BeatingHeartProps) {
  return (
    <group>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 4]} intensity={0.8} />
      <directionalLight position={[-3, 2, -2]} intensity={0.3} color="#8899ff" />
      <BeatingHeartScene {...props} />
      <OrbitControls enablePan enableZoom enableRotate minDistance={2} maxDistance={20} target={[0, 0.3, 0.3]} makeDefault regress />
    </group>
  );
}

interface HeartSheetProps {
  bpm: number;
  onBpmChange: (bpm: number) => void;
  exercise: boolean;
  onExerciseChange: (exercise: boolean) => void;
  selectedPart: string | null;
  onClosePart: () => void;
}

/** Panel: heart-rate controls, or the info card of the tapped part. */
export function HeartSheet({ bpm, onBpmChange, exercise, onExerciseChange, selectedPart, onClosePart }: HeartSheetProps) {
  const part = selectedPart ? PART_INFO[selectedPart] : undefined;
  if (part) {
    return (
      <BottomSheet key={selectedPart} title={part.name} subtitle="Part of the heart" onClose={onClosePart}>
        <p>{part.info}</p>
        <ul className="facts" style={{ marginTop: 8 }}>
          {part.facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      </BottomSheet>
    );
  }
  return (
    <BottomSheet key="controls" title="Beating heart" subtitle={`${bpm} beats per minute · tap any chamber`}>
      <Slider label="Heart rate" value={bpm} min={40} max={180} onChange={onBpmChange} format={(v) => `${v} bpm`} ticks={['Rest', 'Exercise']} />
      <Toggle label={exercise ? '🏃 Exercising (140 bpm)' : '😴 Resting (70 bpm)'} checked={exercise} onChange={onExerciseChange} />
      <p className="field__hint">Red = oxygen-rich blood. Blue = oxygen-poor blood.</p>
    </BottomSheet>
  );
}
