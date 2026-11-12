import { useRef, useState, useEffect } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { SUN, SECONDS_PER_YEAR_AT_1X } from './solarSystemData';
import { sim } from './simStore';
import { registerBody, unregisterBody } from './bodyRegistry';
import { Text3D } from '../../../three/Text3D';
import { useAr } from '../../../xr/ar/arTypes';
import { textureUrl } from '../../../three/assets';
import { useTextureSet } from '../../../three/textures';
import { useQuality } from '../../../three/quality';
import { haptic, isTap } from '../../../three/interaction';

interface SunProps {
  scaleMode: 'visual' | 'true';
  selected: boolean;
  onSelect: (id: string) => void;
}

const SUN_TEXTURE = { map: textureUrl('sun.webp') };

export function Sun({ scaleMode, selected, onSelect }: SunProps) {
  // Names grow in AR, where the whole system can be just a metre wide.
  const { labelScale } = useAr();
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);
  const { map } = useTextureSet(SUN_TEXTURE, ['map']);
  const { sphereSegments } = useQuality();

  // The Sun sits at the origin; register it so the fly-to camera can target it.
  useEffect(() => {
    if (groupRef.current) registerBody(SUN.id, groupRef.current);
    return () => unregisterBody(SUN.id);
  }, []);

  useFrame((_state, delta) => {
    if (meshRef.current) {
      const hoursPerSecond = 8766 / SECONDS_PER_YEAR_AT_1X;
      const rotationPerSecond =
        (2 * Math.PI) / (SUN.rotationPeriodHours * hoursPerSecond);
      meshRef.current.rotation.y += rotationPerSecond * sim.timeSpeed * delta;
    }
  });

  const radius = scaleMode === 'true' ? SUN.trueRadius : SUN.visualRadius;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!isTap(e)) return;
    haptic();
    onSelect(SUN.id);
  };

  return (
    <group ref={groupRef}>
      <mesh
        ref={meshRef}
        rotation={[0, 0, (SUN.axialTilt * Math.PI) / 180]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = 'auto';
        }}
        onClick={handleClick}
      >
        <sphereGeometry args={[radius, sphereSegments, sphereSegments]} />
        <meshBasicMaterial map={map} toneMapped={false} />
      </mesh>
      <pointLight position={[0, 0, 0]} intensity={3} distance={0} decay={0} color="#fffaf0" />
      {/* Soft glow halos */}
      <mesh>
        <sphereGeometry args={[radius * 1.15, 32, 32]} />
        <meshBasicMaterial
          color="#FDB813"
          transparent
          opacity={0.25}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>
      <mesh>
        <sphereGeometry args={[radius * 1.4, 32, 32]} />
        <meshBasicMaterial
          color="#FFA500"
          transparent
          opacity={0.12}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>

      {/* Label */}
      {(selected || hovered) && (
        <Billboard position={[0, radius + 0.5, 0]} scale={labelScale}>
          <Text3D fontSize={0.42} color="#ffe08a" anchorX="center" anchorY="bottom" outlineWidth={0.02} outlineColor="#000000">
            Sun
          </Text3D>
        </Billboard>
      )}
    </group>
  );
}
