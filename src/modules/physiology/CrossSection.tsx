import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { OrbitControls, Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { Text3D } from '../../three/Text3D';
import { BottomSheet } from '../../ui/BottomSheet';
import { SegmentedControl, Slider } from '../../ui/controls';

// Three.js clipping planes "slice" the body. One plane clips everything on one
// side of a given level; moving it with the slider reveals the cross-section.

export type SliceAxis = 'y' | 'x' | 'z';

interface CrossSectionProps {
  sliceY: number; // position of the slice (0 = bottom, 1 = top)
  axis: SliceAxis;
}

function CrossSectionScene({ sliceY, axis }: CrossSectionProps) {
  const get = useThree((state) => state.get);
  useEffect(() => {
    get().gl.localClippingEnabled = true;
  }, [get]);

  // sliceY 0 → clip everything (show nothing); 1 → show the whole body.
  const planeConstant = -5 + sliceY * 10;
  const clippingPlanes = useMemo(() => {
    const normal =
      axis === 'y' ? new THREE.Vector3(0, -1, 0) : axis === 'x' ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 0, -1);
    return [new THREE.Plane(normal, planeConstant)];
  }, [axis, planeConstant]);

  // A material factory that applies clipping.
  const organMat = (color: string) => (
    <meshStandardMaterial color={color} roughness={0.6} transparent opacity={0.9} side={THREE.DoubleSide} clippingPlanes={clippingPlanes} clipShadows />
  );

  // The slice indicator (visible ring at the cut)
  const slicePos: [number, number, number] =
    axis === 'y' ? [0, planeConstant, 0] : axis === 'x' ? [planeConstant, 0, 0] : [0, 0, planeConstant];
  const sliceRot: [number, number, number] =
    axis === 'y' ? [0, 0, 0] : axis === 'x' ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0];

  return (
    <group>
      {/* Slice indicator ring (shows where the cut is) */}
      <mesh position={slicePos} rotation={sliceRot}>
        <ringGeometry args={[0.9, 1.05, 64]} />
        <meshBasicMaterial color="#ff5a5a" side={THREE.DoubleSide} transparent opacity={0.7} />
      </mesh>
      {/* Slice plane (a faint disc filling the ring) */}
      <mesh position={slicePos} rotation={sliceRot}>
        <circleGeometry args={[0.9, 64]} />
        <meshBasicMaterial color="#ff5a5a" side={THREE.DoubleSide} transparent opacity={0.08} depthWrite={false} />
      </mesh>

      {/* Body parts — each clipped by the plane */}
      {/* Head */}
      <mesh position={[0, 4.2, 0]}>
        <sphereGeometry args={[0.75, 32, 32]} />
        {organMat('#e8c4a0')}
      </mesh>
      {/* Torso (capsule) */}
      <mesh position={[0, 1.5, 0]}>
        <capsuleGeometry args={[0.95, 2.2, 8, 16]} />
        {organMat('#e8c4a0')}
      </mesh>
      {/* Pelvis */}
      <mesh position={[0, -0.5, 0]}>
        <capsuleGeometry args={[0.85, 0.3, 8, 16]} />
        {organMat('#e8c4a0')}
      </mesh>
      {/* Heart */}
      <mesh position={[-0.3, 1.9, 0.4]}>
        <sphereGeometry args={[0.4, 24, 24]} />
        {organMat('#d62828')}
      </mesh>
      {/* Lungs */}
      <mesh position={[-0.9, 2.2, 0.2]} scale={[0.5, 1.4, 0.5]}>
        <sphereGeometry args={[1, 24, 24]} />
        {organMat('#f77f00')}
      </mesh>
      <mesh position={[0.9, 2.2, 0.2]} scale={[0.5, 1.4, 0.5]}>
        <sphereGeometry args={[1, 24, 24]} />
        {organMat('#f77f00')}
      </mesh>
      {/* Liver */}
      <mesh position={[-0.5, 1.1, 0.3]} scale={[0.7, 0.4, 0.4]}>
        <sphereGeometry args={[1, 24, 24]} />
        {organMat('#e09f3e')}
      </mesh>
      {/* Stomach */}
      <mesh position={[0.3, 1.0, 0.4]} scale={[0.6, 0.5, 0.4]}>
        <sphereGeometry args={[1, 24, 24]} />
        {organMat('#fcbf49')}
      </mesh>
      {/* Kidneys */}
      <mesh position={[-0.5, 0.5, -0.3]} scale={[0.3, 0.5, 0.25]}>
        <sphereGeometry args={[1, 24, 24]} />
        {organMat('#2a9d8f')}
      </mesh>
      <mesh position={[0.5, 0.5, -0.3]} scale={[0.3, 0.5, 0.25]}>
        <sphereGeometry args={[1, 24, 24]} />
        {organMat('#2a9d8f')}
      </mesh>
      {/* Intestines */}
      <mesh position={[0, 0.0, 0.5]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.5, 0.06, 16, 48]} />
        {organMat('#fcbf49')}
      </mesh>
      <mesh position={[0, -0.7, 0.4]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.4, 0.08, 16, 48]} />
        {organMat('#d4912e')}
      </mesh>
      {/* Brain */}
      <mesh position={[0, 4.2, 0]} scale={[0.7, 0.6, 0.7]}>
        <sphereGeometry args={[1, 24, 24]} />
        {organMat('#7209b7')}
      </mesh>
      {/* Spine */}
      {Array.from({ length: 10 }).map((_, i) => (
        <mesh key={i} position={[0, 3.0 - i * 0.45, -0.3]}>
          <cylinderGeometry args={[0.1, 0.1, 0.15, 12]} />
          {organMat('#e0e0e0')}
        </mesh>
      ))}
      {/* Arms */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 1.15, 2.2, 0]} rotation={[0, 0, side * 0.15]}>
          <capsuleGeometry args={[0.18, 1.2, 8, 12]} />
          {organMat('#e8c4a0')}
        </mesh>
      ))}
      {/* Legs */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 0.45, -1.6, 0]}>
            <capsuleGeometry args={[0.28, 1.8, 8, 12]} />
            {organMat('#e8c4a0')}
          </mesh>
          <mesh position={[side * 0.45, -3.6, 0]}>
            <capsuleGeometry args={[0.22, 1.8, 8, 12]} />
            {organMat('#e8c4a0')}
          </mesh>
        </group>
      ))}

      {/* Slice label */}
      <Billboard position={[1.5, 4.5, 0]}>
        <Text3D fontSize={0.25} color="#ff5a5a" anchorX="center" anchorY="bottom" outlineWidth={0.015} outlineColor="#000000">
          {axis.toUpperCase()} slice: {(sliceY * 100).toFixed(0)}%
        </Text3D>
      </Billboard>
    </group>
  );
}

/** 3D: an MRI-style cutting plane through the body. */
export default function CrossSection(props: CrossSectionProps) {
  return (
    <group>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 4]} intensity={0.8} />
      <CrossSectionScene {...props} />
      <OrbitControls enablePan enableZoom enableRotate minDistance={3} maxDistance={30} target={[0, 1, 0]} makeDefault regress />
    </group>
  );
}

const LEGEND: [string, string][] = [
  ['#d62828', 'Heart'],
  ['#f77f00', 'Lungs'],
  ['#e09f3e', 'Liver'],
  ['#fcbf49', 'Stomach / intestines'],
  ['#2a9d8f', 'Kidneys'],
  ['#9b5de5', 'Brain'],
  ['#e0e0e0', 'Spine'],
];

interface CrossSectionSheetProps {
  axis: SliceAxis;
  setAxis: (axis: SliceAxis) => void;
  sliceY: number;
  setSliceY: (value: number) => void;
}

export function CrossSectionSheet({ axis, setAxis, sliceY, setSliceY }: CrossSectionSheetProps) {
  return (
    <BottomSheet title="Cross-section" subtitle="Like an MRI scan — no cutting needed!">
      <SegmentedControl
        label="Slice direction"
        value={axis}
        options={[
          { value: 'y', label: '↕ Top' },
          { value: 'x', label: '↔ Side' },
          { value: 'z', label: '⤢ Front' },
        ]}
        onChange={setAxis}
      />
      <div className="sheet__section">
        <Slider
          label="Slice position"
          value={Math.round(sliceY * 100)}
          min={0}
          max={100}
          onChange={(v) => setSliceY(v / 100)}
          format={(v) => `${v}%`}
          hint={`Move the slider to scan from ${axis === 'y' ? 'feet to head' : axis === 'x' ? 'left to right' : 'front to back'}.`}
        />
      </div>
      <div className="sheet__section">
        <div className="sheet__label">What you can see</div>
        <div className="chip-row">
          {LEGEND.map(([color, name]) => (
            <span key={name} className="chip" style={{ pointerEvents: 'none' }}>
              <span className="chip__dot" style={{ background: color, opacity: 1 }} />
              {name}
            </span>
          ))}
        </div>
      </div>
    </BottomSheet>
  );
}
