import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, Billboard, Line } from '@react-three/drei';
import * as THREE from 'three';
import { Text3D } from '../../three/Text3D';
import { createRng } from '../../three/random';
import { haptic, isTap } from '../../three/interaction';
import { BottomSheet } from '../../ui/BottomSheet';
import { Chip, SegmentedControl } from '../../ui/controls';

export type BrainView = 'brain' | 'neuron';

const LOBE_INFO: Record<string, { name: string; color: string; function: string; facts: string[] }> = {
  frontal: {
    name: 'Frontal Lobe',
    color: '#ef476f',
    function: 'Thinking, planning, decision-making, personality, and voluntary movement',
    facts: ['Largest lobe of the brain', 'Controls personality and emotions', 'Home to the motor cortex', 'Develops until about age 25'],
  },
  parietal: {
    name: 'Parietal Lobe',
    color: '#ffd166',
    function: 'Touch, temperature, pain, and spatial awareness',
    facts: ['Processes touch and temperature', 'Helps you know where your body is', 'Integrates senses', 'Contains the sensory cortex'],
  },
  temporal: {
    name: 'Temporal Lobe',
    color: '#06d6a0',
    function: 'Hearing, language, memory, and emotion',
    facts: ['Processes sound and hearing', 'Important for memory (hippocampus)', 'Helps understand language', 'Recognises faces'],
  },
  occipital: {
    name: 'Occipital Lobe',
    color: '#118ab2',
    function: 'Vision and visual processing',
    facts: ['Processes what you see', 'Recognises shapes and colours', 'Smallest lobe at the back of the brain', 'Connects to the eyes via the optic nerve'],
  },
  cerebellum: {
    name: 'Cerebellum',
    color: '#9d4edd',
    function: 'Balance, coordination, and fine movement',
    facts: ['Means "little brain" in Latin', 'Coordinates movement', 'Helps you keep your balance', 'Has more neurons than the rest of the brain'],
  },
  brainstem: {
    name: 'Brainstem',
    color: '#9a9a9a',
    function: 'Connects brain to spine; controls breathing, heartbeat, and other automatic functions',
    facts: ['Controls breathing and heartbeat', 'You cannot live without it', 'Connects brain to spinal cord', 'Controls sleep and wake cycles'],
  },
};

function BrainScene({ selectedLobe, onSelectLobe }: { selectedLobe: string | null; onSelectLobe: (id: string | null) => void }) {
  const lobeMat = (key: string, baseColor: string) => {
    const sel = selectedLobe === key;
    return (
      <meshStandardMaterial
        color={sel ? '#ffffff' : baseColor}
        emissive={baseColor}
        emissiveIntensity={sel ? 0.5 : 0.15}
        roughness={0.6}
        transparent
        opacity={sel || selectedLobe === null ? 0.95 : 0.5}
      />
    );
  };
  // Tap a lobe in 3D to select it (drags that rotate the camera are ignored).
  const tap = (key: string) => ({
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (!isTap(e)) return;
      haptic();
      onSelectLobe(selectedLobe === key ? null : key);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      document.body.style.cursor = 'auto';
    },
  });

  return (
    <group>
      {/* Cerebrum: two hemispheres, divided into lobes */}
      {/* Right hemisphere (left from viewer's perspective) */}
      <mesh position={[0.45, 0.3, 0]} {...tap('frontal')}>
        <sphereGeometry args={[0.55, 32, 32, 0, Math.PI]} />
        {lobeMat('frontal', '#ef476f')}
      </mesh>
      <mesh position={[0.45, 0.3, -0.4]} rotation={[0, Math.PI / 2, 0]} {...tap('parietal')}>
        <sphereGeometry args={[0.55, 32, 32, 0, Math.PI]} />
        {lobeMat('parietal', '#ffd166')}
      </mesh>
      <mesh position={[0.45, -0.1, -0.3]} rotation={[0, Math.PI, 0]} {...tap('temporal')}>
        <sphereGeometry args={[0.5, 32, 32, 0, Math.PI]} />
        {lobeMat('temporal', '#06d6a0')}
      </mesh>
      <mesh position={[0.45, 0.3, -0.7]} rotation={[0, Math.PI / 2, 0]} {...tap('occipital')}>
        <sphereGeometry args={[0.5, 32, 32, 0, Math.PI]} />
        {lobeMat('occipital', '#118ab2')}
      </mesh>
      {/* Left hemisphere (mirror) */}
      <mesh position={[-0.45, 0.3, 0]} {...tap('frontal')}>
        <sphereGeometry args={[0.55, 32, 32, Math.PI, Math.PI]} />
        {lobeMat('frontal', '#ef476f')}
      </mesh>
      <mesh position={[-0.45, 0.3, -0.4]} rotation={[0, Math.PI / 2, 0]} {...tap('parietal')}>
        <sphereGeometry args={[0.55, 32, 32, Math.PI, Math.PI]} />
        {lobeMat('parietal', '#ffd166')}
      </mesh>
      <mesh position={[-0.45, -0.1, -0.3]} rotation={[0, Math.PI, 0]} {...tap('temporal')}>
        <sphereGeometry args={[0.5, 32, 32, Math.PI, Math.PI]} />
        {lobeMat('temporal', '#06d6a0')}
      </mesh>
      <mesh position={[-0.45, 0.3, -0.7]} rotation={[0, Math.PI / 2, 0]} {...tap('occipital')}>
        <sphereGeometry args={[0.5, 32, 32, Math.PI, Math.PI]} />
        {lobeMat('occipital', '#118ab2')}
      </mesh>

      {/* Cerebellum (back-bottom) */}
      <mesh position={[0, -0.3, -0.7]} {...tap('cerebellum')}>
        <sphereGeometry args={[0.3, 24, 24]} />
        {lobeMat('cerebellum', '#9d4edd')}
      </mesh>

      {/* Brainstem (extending down from cerebellum) */}
      <mesh position={[0, -0.7, -0.4]} {...tap('brainstem')}>
        <cylinderGeometry args={[0.12, 0.15, 0.6, 12]} />
        {lobeMat('brainstem', '#777777')}
      </mesh>

      {/* Surface folds (decorative wrinkles) */}
      {Array.from({ length: 12 }).map((_, i) => {
        const theta = (i / 12) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(theta) * 0.55, 0.3 + Math.sin(theta * 2) * 0.2, Math.sin(theta) * 0.55 - 0.2]}>
            <torusGeometry args={[0.3, 0.015, 6, 16, Math.PI * 0.4]} />
            <meshBasicMaterial color="#aa5577" transparent opacity={0.3} />
          </mesh>
        );
      })}

      {/* Labels */}
      <Billboard position={[0.7, 0.6, 0.3]}>
        <Text3D fontSize={0.15} color="#ff8899" anchorX="center" anchorY="bottom" outlineWidth={0.01} outlineColor="#000000">
          Frontal
        </Text3D>
      </Billboard>
      <Billboard position={[0.7, 0.6, -0.7]}>
        <Text3D fontSize={0.15} color="#ffe08a" anchorX="center" anchorY="bottom" outlineWidth={0.01} outlineColor="#000000">
          Parietal
        </Text3D>
      </Billboard>
      <Billboard position={[0.5, -0.3, -0.2]}>
        <Text3D fontSize={0.15} color="#80e8c0" anchorX="center" anchorY="bottom" outlineWidth={0.01} outlineColor="#000000">
          Temporal
        </Text3D>
      </Billboard>
      <Billboard position={[0.6, 0.4, -1.1]}>
        <Text3D fontSize={0.15} color="#7fb8d0" anchorX="center" anchorY="bottom" outlineWidth={0.01} outlineColor="#000000">
          Occipital
        </Text3D>
      </Billboard>
      <Billboard position={[0, -0.5, -0.9]}>
        <Text3D fontSize={0.15} color="#c88aff" anchorX="center" anchorY="bottom" outlineWidth={0.01} outlineColor="#000000">
          Cerebellum
        </Text3D>
      </Billboard>
      <Billboard position={[0, -1.1, -0.4]}>
        <Text3D fontSize={0.15} color="#aaaaaa" anchorX="center" anchorY="bottom" outlineWidth={0.01} outlineColor="#000000">
          Brainstem
        </Text3D>
      </Billboard>
    </group>
  );
}

function NeuronScene() {
  const signalRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!signalRef.current) return;
    // Signal travels along the axon from left to right, then resets.
    const t = (state.clock.elapsedTime % 2.5) / 2.5;
    signalRef.current.position.x = -2.5 + t * 5.0;
    (signalRef.current.material as THREE.MeshBasicMaterial).opacity = t < 0.05 || t > 0.95 ? 0 : 1;
  });

  // Dendrites as branching lines (seeded so they look the same every time).
  const dendrites = useMemo(() => {
    const rng = createRng(13);
    const lines: [number, number, number][][] = [];
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const baseX = -2.5;
      const len = 0.8 + rng() * 0.3;
      const midX = baseX - Math.cos(angle) * len * 0.5;
      const midY = Math.sin(angle) * len * 0.5;
      lines.push([
        [baseX, 0, 0],
        [midX, midY, 0],
        [baseX - Math.cos(angle) * len, Math.sin(angle) * len, 0],
      ]);
      // Small branches off the middle
      for (let j = 0; j < 2; j++) {
        const bAngle = angle + (rng() - 0.5) * 1.0;
        lines.push([
          [midX, midY, 0],
          [midX - Math.cos(bAngle) * 0.3, midY + Math.sin(bAngle) * 0.3, 0],
        ]);
      }
    }
    return lines;
  }, []);

  return (
    <group>
      {/* Soma (cell body) */}
      <mesh position={[-2.5, 0, 0]}>
        <sphereGeometry args={[0.4, 24, 24]} />
        <meshStandardMaterial color="#9d4edd" roughness={0.5} emissive="#7209b7" emissiveIntensity={0.2} />
      </mesh>
      {/* Nucleus */}
      <mesh position={[-2.5, 0, 0]}>
        <sphereGeometry args={[0.15, 16, 16]} />
        <meshStandardMaterial color="#5a189a" roughness={0.5} />
      </mesh>
      {/* Dendrites (input branches) */}
      {dendrites.map((points, i) => (
        <Line key={i} points={points} color="#c77dff" lineWidth={3} />
      ))}
      {/* Axon (long output fibre) */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.08, 0.08, 5.0, 12]} />
        <meshStandardMaterial color="#e0aaff" roughness={0.5} transparent opacity={0.9} />
      </mesh>
      {/* Myelin sheath (segmented insulating beads along the axon) */}
      {Array.from({ length: 6 }).map((_, i) => (
        <mesh key={i} position={[-2.0 + i * 0.85, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.16, 0.16, 0.4, 12]} />
          <meshStandardMaterial color="#ffd6a5" roughness={0.4} transparent opacity={0.85} />
        </mesh>
      ))}
      {/* Axon terminals (output branches) */}
      {[-0.3, 0, 0.3].map((y) => (
        <mesh key={y} position={[2.7, y, 0]}>
          <sphereGeometry args={[0.08, 12, 12]} />
          <meshStandardMaterial color="#c77dff" roughness={0.5} />
        </mesh>
      ))}
      {/* Travelling signal pulse */}
      <mesh ref={signalRef} position={[-2.5, 0, 0]}>
        <sphereGeometry args={[0.18, 16, 16]} />
        <meshBasicMaterial color="#ffea00" transparent opacity={1} toneMapped={false} />
      </mesh>

      {/* Labels */}
      <Billboard position={[-2.5, 0.7, 0]}>
        <Text3D fontSize={0.22} color="#c77dff" anchorX="center" anchorY="bottom" outlineWidth={0.015} outlineColor="#000000">
          Soma (cell body)
        </Text3D>
      </Billboard>
      <Billboard position={[-3.5, 0.8, 0]}>
        <Text3D fontSize={0.18} color="#c77dff" anchorX="center" anchorY="bottom" outlineWidth={0.012} outlineColor="#000000">
          Dendrites (input)
        </Text3D>
      </Billboard>
      <Billboard position={[0, 0.4, 0]}>
        <Text3D fontSize={0.2} color="#e0aaff" anchorX="center" anchorY="bottom" outlineWidth={0.012} outlineColor="#000000">
          Axon (output)
        </Text3D>
      </Billboard>
      <Billboard position={[-1.0, -0.5, 0]}>
        <Text3D fontSize={0.14} color="#ffd6a5" anchorX="center" anchorY="bottom" outlineWidth={0.01} outlineColor="#000000">
          Myelin sheath (insulation)
        </Text3D>
      </Billboard>
      <Billboard position={[3.0, 0.7, 0]}>
        <Text3D fontSize={0.16} color="#c77dff" anchorX="center" anchorY="bottom" outlineWidth={0.012} outlineColor="#000000">
          Terminals
        </Text3D>
      </Billboard>
      <Billboard position={[0, 1.2, 0]}>
        <Text3D fontSize={0.18} color="#ffea00" anchorX="center" anchorY="bottom" outlineWidth={0.012} outlineColor="#000000">
          → Signal pulse travelling along the axon
        </Text3D>
      </Billboard>
    </group>
  );
}

interface BrainProps {
  view: BrainView;
  selectedLobe: string | null;
  onSelectLobe: (id: string | null) => void;
}

/** 3D: the brain's lobes (tap one), or a neuron with a travelling signal. */
export default function Brain({ view, selectedLobe, onSelectLobe }: BrainProps) {
  return (
    <group>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 4]} intensity={0.8} />
      {view === 'brain' ? <BrainScene selectedLobe={selectedLobe} onSelectLobe={onSelectLobe} /> : <NeuronScene />}
      <OrbitControls enablePan enableZoom enableRotate minDistance={2} maxDistance={20} target={[0, 0, 0]} makeDefault regress />
    </group>
  );
}

interface BrainSheetProps {
  view: BrainView;
  onViewChange: (view: BrainView) => void;
  selectedLobe: string | null;
  onSelectLobe: (id: string | null) => void;
}

export function BrainSheet({ view, onViewChange, selectedLobe, onSelectLobe }: BrainSheetProps) {
  const lobe = selectedLobe ? LOBE_INFO[selectedLobe] : undefined;
  return (
    <BottomSheet title={view === 'neuron' ? 'A neuron' : lobe ? lobe.name : 'The brain'} subtitle={view === 'brain' && !lobe ? 'Tap a coloured part' : undefined}>
      <SegmentedControl
        label="Brain view"
        value={view}
        options={[
          { value: 'brain', label: 'Whole brain' },
          { value: 'neuron', label: 'Neuron zoom' },
        ]}
        onChange={onViewChange}
      />
      {view === 'brain' ? (
        <div className="sheet__section">
          <div className="chip-row">
            {Object.entries(LOBE_INFO).map(([id, l]) => (
              <Chip key={id} selected={selectedLobe === id} color={l.color} onClick={() => onSelectLobe(selectedLobe === id ? null : id)}>
                {l.name}
              </Chip>
            ))}
          </div>
          {lobe ? (
            <>
              <p style={{ marginTop: 10 }}>
                <b>What it does:</b> {lobe.function}
              </p>
              <ul className="facts" style={{ marginTop: 8 }}>
                {lobe.facts.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
            </>
          ) : (
            <p style={{ marginTop: 10 }}>The brain has different regions (lobes), each with its own jobs. Tap one to learn what it does.</p>
          )}
        </div>
      ) : (
        <div className="sheet__section">
          <p>
            A neuron is a nerve cell. It receives signals through its <b>dendrites</b>, processes them in the <b>soma</b> (cell body), and sends
            them out along its <b>axon</b>. The yellow pulse is a signal travelling along the axon.
          </p>
          <ul className="facts" style={{ marginTop: 8 }}>
            <li>Signals can travel up to 120 m/s</li>
            <li>The myelin sheath works like insulation and makes signals faster</li>
            <li>Your brain has about 86 billion neurons</li>
          </ul>
        </div>
      )}
    </BottomSheet>
  );
}
