import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { OrbitControls, Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { Text3D } from '../../three/Text3D';
import { createRng } from '../../three/random';
import { BottomSheet } from '../../ui/BottomSheet';
import { SegmentedControl, Slider } from '../../ui/controls';

export type LungView = 'lungs' | 'alveoli';

function LungsScene({ breathingRate }: { breathingRate: number }) {
  const leftLungRef = useRef<THREE.Mesh>(null);
  const rightLungRef = useRef<THREE.Mesh>(null);
  const tRef = useRef(0);

  useFrame((_, delta) => {
    // Breathing cycle: one breath every (60/rate) seconds; continuous sine.
    const breathDuration = 60 / breathingRate;
    tRef.current += delta;
    const cyclePos = (tRef.current % breathDuration) / breathDuration;
    const scale = 1.0 + 0.2 * Math.sin(cyclePos * Math.PI * 2);
    leftLungRef.current?.scale.set(1, scale, 1);
    rightLungRef.current?.scale.set(1, scale, 1);
  });

  return (
    <group>
      {/* Trachea */}
      <mesh position={[0, 2.0, 0]}>
        <cylinderGeometry args={[0.18, 0.2, 1.0, 16]} />
        <meshStandardMaterial color="#f4a261" roughness={0.5} />
      </mesh>
      {/* Cartilage rings on trachea */}
      {Array.from({ length: 5 }).map((_, i) => (
        <mesh key={i} position={[0, 2.4 - i * 0.18, 0]}>
          <torusGeometry args={[0.2, 0.025, 8, 16]} />
          <meshStandardMaterial color="#e9c46a" roughness={0.6} />
        </mesh>
      ))}
      {/* Bronchi (split) */}
      {[-0.3, 0.3].map((x) => (
        <mesh key={x} position={[x, 1.3, 0]} rotation={[0, 0, x > 0 ? 0.4 : -0.4]}>
          <cylinderGeometry args={[0.12, 0.1, 0.6, 12]} />
          <meshStandardMaterial color="#f4a261" roughness={0.5} />
        </mesh>
      ))}
      {/* Left lung */}
      <mesh ref={leftLungRef} position={[-0.85, 0.4, 0]}>
        <sphereGeometry args={[0.6, 32, 32]} />
        <meshStandardMaterial color="#f77f00" roughness={0.7} transparent opacity={0.9} />
      </mesh>
      {/* Right lung (larger, 3 lobes) */}
      <mesh ref={rightLungRef} position={[0.85, 0.4, 0]}>
        <sphereGeometry args={[0.65, 32, 32]} />
        <meshStandardMaterial color="#f77f00" roughness={0.7} transparent opacity={0.9} />
      </mesh>
      {/* Lobe divisions (visual lines) */}
      {[-0.85, 0.85].map((x) => (
        <mesh key={x} position={[x, 0.4, 0.61]}>
          <torusGeometry args={[0.4, 0.015, 8, 32, Math.PI]} />
          <meshBasicMaterial color="#c0561a" transparent opacity={0.5} />
        </mesh>
      ))}
      {/* Nose/mouth (top) */}
      <mesh position={[0, 3.0, 0.3]}>
        <coneGeometry args={[0.15, 0.3, 12]} />
        <meshStandardMaterial color="#e8c4a0" roughness={0.7} />
      </mesh>
      <Billboard position={[0, 2.7, 0]}>
        <Text3D fontSize={0.18} color="#ffe08a" anchorX="center" anchorY="bottom" outlineWidth={0.012} outlineColor="#000000">
          Nose / mouth (air in)
        </Text3D>
      </Billboard>
      <Billboard position={[0, 2.1, 0.25]}>
        <Text3D fontSize={0.16} color="#fff" anchorX="center" anchorY="bottom" outlineWidth={0.01} outlineColor="#000000">
          Trachea
        </Text3D>
      </Billboard>
      <Billboard position={[-0.85, -0.3, 0]}>
        <Text3D fontSize={0.18} color="#ffd966" anchorX="center" anchorY="bottom" outlineWidth={0.012} outlineColor="#000000">
          Left lung
        </Text3D>
      </Billboard>
      <Billboard position={[0.85, -0.3, 0]}>
        <Text3D fontSize={0.18} color="#ffd966" anchorX="center" anchorY="bottom" outlineWidth={0.012} outlineColor="#000000">
          Right lung
        </Text3D>
      </Billboard>
    </group>
  );
}

const ALVEOLI_PARTICLES = 200;

function AlveoliScene() {
  const particlesRef = useRef<THREE.Points>(null);
  const phasesRef = useRef<Float32Array | null>(null);

  // O2 (green) and CO2 (yellow) particles + the small bumps on the inner wall.
  const { positions, colors, startPhases, bumps } = useMemo(() => {
    const rng = createRng(9);
    const pos = new Float32Array(ALVEOLI_PARTICLES * 3);
    const col = new Float32Array(ALVEOLI_PARTICLES * 3);
    const phases = new Float32Array(ALVEOLI_PARTICLES);
    for (let i = 0; i < ALVEOLI_PARTICLES; i++) {
      phases[i] = rng();
      col.set(i < ALVEOLI_PARTICLES / 2 ? [0.2, 0.9, 0.3] : [0.9, 0.7, 0.1], i * 3);
    }
    const bumpList = Array.from({ length: 20 }, (_, i): [number, number, number] => {
      const theta = (i / 20) * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      return [1.15 * Math.sin(phi) * Math.cos(theta), 1.15 * Math.cos(phi), 1.15 * Math.sin(phi) * Math.sin(theta)];
    });
    return { positions: pos, colors: col, startPhases: phases, bumps: bumpList };
  }, []);

  useFrame((state, delta) => {
    const points = particlesRef.current;
    if (!points) return;
    if (!phasesRef.current) phasesRef.current = startPhases.slice();
    const phases = phasesRef.current;
    const wobble = state.clock.elapsedTime;
    const attr = points.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < ALVEOLI_PARTICLES; i++) {
      const p = (phases[i] = (phases[i] + delta * 0.3) % 1);
      let x = 0;
      let y = 0;
      if (i < ALVEOLI_PARTICLES / 2) {
        // O2: airway (top) → alveolus → into the blood vessel (bottom)
        if (p < 0.4) {
          y = 3.0 - p * 4 * 2.5;
          x = 0.1 * Math.sin(p * 20);
        } else if (p < 0.7) {
          const t = (p - 0.4) / 0.3;
          y = 0.5 - t * 1.0;
          x = 0.3 * Math.sin(t * Math.PI) + Math.sin(wobble * 7 + i) * 0.05;
        } else {
          const t = (p - 0.7) / 0.3;
          y = -0.5 - t * 1.5;
          x = -0.3 + t * 0.3;
        }
      } else {
        // CO2: blood (bottom) → alveolus → out through the airway (top)
        if (p < 0.4) {
          y = -2.0 + p * 4 * 2.0;
          x = -0.1 * Math.sin(p * 15);
        } else if (p < 0.7) {
          const t = (p - 0.4) / 0.3;
          y = -0.2 + t * 1.0;
          x = -0.3 * Math.sin(t * Math.PI);
        } else {
          const t = (p - 0.7) / 0.3;
          y = 0.8 + t * 2.0;
          x = 0.1;
        }
      }
      attr.setXYZ(i, x, y, 0);
    }
    attr.needsUpdate = true;
  });

  return (
    <group>
      {/* Alveolus (large sac) */}
      <mesh>
        <sphereGeometry args={[1.2, 32, 32]} />
        <meshStandardMaterial color="#f77f00" roughness={0.6} transparent opacity={0.3} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* Inner surface texture (small bumps) */}
      {bumps.map((position, i) => (
        <mesh key={i} position={position}>
          <sphereGeometry args={[0.06, 8, 8]} />
          <meshStandardMaterial color="#e9c46a" roughness={0.6} />
        </mesh>
      ))}
      {/* Airway tube (top) */}
      <mesh position={[0, 2.0, 0]}>
        <cylinderGeometry args={[0.25, 0.4, 1.8, 16]} />
        <meshStandardMaterial color="#f4a261" roughness={0.5} transparent opacity={0.7} side={THREE.DoubleSide} />
      </mesh>
      {/* Blood vessel (bottom) */}
      <mesh position={[0, -2.0, 0]} rotation={[0, 0, 0.1]}>
        <cylinderGeometry args={[0.3, 0.3, 1.8, 16]} />
        <meshStandardMaterial color="#d62828" roughness={0.5} transparent opacity={0.6} side={THREE.DoubleSide} />
      </mesh>

      {/* Gas exchange particles */}
      <points ref={particlesRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[colors, 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.12} sizeAttenuation vertexColors transparent opacity={0.95} depthWrite={false} />
      </points>

      {/* Labels */}
      <Billboard position={[0, 2.7, 0]}>
        <Text3D fontSize={0.3} color="#ffe08a" anchorX="center" anchorY="bottom" outlineWidth={0.02} outlineColor="#000000">
          Airway (in/out)
        </Text3D>
      </Billboard>
      <Billboard position={[0, 0, 1.3]}>
        <Text3D fontSize={0.4} color="#fff" anchorX="center" anchorY="bottom" outlineWidth={0.025} outlineColor="#000000">
          Alveolus
        </Text3D>
      </Billboard>
      <Billboard position={[0, -2.7, 0]}>
        <Text3D fontSize={0.3} color="#ff8888" anchorX="center" anchorY="bottom" outlineWidth={0.02} outlineColor="#000000">
          Blood vessel
        </Text3D>
      </Billboard>
    </group>
  );
}

/** 3D: breathing lungs, or the alveolus gas-exchange zoom. */
export default function Lungs({ breathingRate, view }: { breathingRate: number; view: LungView }) {
  return (
    <group>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 4]} intensity={0.8} />
      {view === 'lungs' ? <LungsScene breathingRate={breathingRate} /> : <AlveoliScene />}
      <OrbitControls
        enablePan
        enableZoom
        enableRotate
        minDistance={view === 'lungs' ? 3 : 2}
        maxDistance={view === 'lungs' ? 20 : 15}
        target={[0, view === 'lungs' ? 1 : 0, 0]}
        makeDefault
        regress
      />
    </group>
  );
}

interface LungsSheetProps {
  view: LungView;
  onViewChange: (view: LungView) => void;
  breathingRate: number;
  onBreathingRateChange: (rate: number) => void;
}

export function LungsSheet({ view, onViewChange, breathingRate, onBreathingRateChange }: LungsSheetProps) {
  return (
    <BottomSheet title={view === 'lungs' ? 'The lungs' : 'Alveoli — gas exchange'} subtitle={view === 'lungs' ? `${breathingRate} breaths per minute` : 'Oxygen in, carbon dioxide out'}>
      <SegmentedControl
        label="Lungs view"
        value={view}
        options={[
          { value: 'lungs', label: 'Whole lungs' },
          { value: 'alveoli', label: 'Alveoli zoom' },
        ]}
        onChange={onViewChange}
      />
      {view === 'lungs' ? (
        <div className="sheet__section">
          <Slider label="Breaths per minute" value={breathingRate} min={6} max={40} onChange={onBreathingRateChange} hint="Resting is about 12–16; exercise can push it to 40." />
          <p style={{ marginTop: 8 }}>
            When you breathe in, your lungs expand and fill with air. When you breathe out, they shrink. Air travels through the nose, trachea
            and bronchi into tiny sacs called alveoli.
          </p>
          <ul className="facts" style={{ marginTop: 8 }}>
            <li>About 300 million alveoli in your lungs</li>
            <li>The left lung is smaller to make room for the heart</li>
          </ul>
        </div>
      ) : (
        <div className="sheet__section">
          <p>
            Each alveolus is a tiny air sac wrapped in blood vessels. Oxygen (O₂, green) moves from the air into the blood. Carbon dioxide (CO₂,
            yellow) moves from the blood into the air, to be breathed out.
          </p>
          <ul className="facts" style={{ marginTop: 8 }}>
            <li>The walls are only one cell thick, so gases pass quickly</li>
            <li>300 million alveoli give a surface as big as a tennis court</li>
          </ul>
        </div>
      )}
    </BottomSheet>
  );
}
