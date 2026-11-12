import { useRef, useState, useEffect, useMemo } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Billboard } from '@react-three/drei';
import * as THREE from 'three';
import type { MoonData } from './solarSystemData';
import { sim } from './simStore';
import { moonMeanMotionPerSecond, rotationSpeedPerSecond, deterministicPhase } from './orbitalMath';
import { SECONDS_PER_YEAR_AT_1X } from './solarSystemData';
import { registerBody, unregisterBody } from './bodyRegistry';
import { Text3D } from '../../../three/Text3D';
import { useAr } from '../../../xr/ar/arTypes';
import { textureUrl } from '../../../three/assets';
import { useTextureSet } from '../../../three/textures';
import { haptic, isTap } from '../../../three/interaction';

interface MoonProps {
  data: MoonData;
  scaleMode: 'visual' | 'true';
  selected: boolean;
  onSelect: (id: string) => void;
}

export function Moon({ data, scaleMode, selected, onSelect }: MoonProps) {
  // Names grow in AR, where the whole system can be just a metre wide.
  const { labelScale } = useAr();
  const orbitRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const meanAnomalyRef = useRef<number>(deterministicPhase(data.id));
  const [hovered, setHovered] = useState(false);

  const urls = useMemo(() => {
    const set: Partial<Record<'map' | 'bumpMap', string>> = { map: textureUrl(data.texture) };
    if (data.bumpMap) set.bumpMap = textureUrl(data.bumpMap);
    return set as Record<'map' | 'bumpMap', string>;
  }, [data]);
  const textures = useTextureSet(urls, ['map']);

  const radius = scaleMode === 'true' ? data.trueRadius : data.visualRadius;
  const orbitDistance = scaleMode === 'true' ? data.trueDistance : data.visualDistance;

  const meanMotion = moonMeanMotionPerSecond(
    data.orbitalPeriodDays,
    SECONDS_PER_YEAR_AT_1X,
  );
  const spinSpeed = rotationSpeedPerSecond(
    data.rotationPeriodHours,
    SECONDS_PER_YEAR_AT_1X,
  );

  // Register this moon's orbit group so the fly-to camera can find it.
  useEffect(() => {
    if (orbitRef.current) registerBody(data.id, orbitRef.current);
    return () => unregisterBody(data.id);
  }, [data.id]);

  useFrame((_state, delta) => {
    // Advance mean anomaly and place the moon on its (near-circular) orbit.
    meanAnomalyRef.current += meanMotion * sim.timeSpeed * delta;
    if (orbitRef.current) {
      const angle = meanAnomalyRef.current;
      orbitRef.current.position.set(
        Math.cos(angle) * orbitDistance,
        0,
        Math.sin(angle) * orbitDistance,
      );
    }
    if (meshRef.current) {
      meshRef.current.rotation.y += spinSpeed * sim.timeSpeed * delta;
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!isTap(e)) return;
    haptic();
    onSelect(data.id);
  };

  return (
    <group ref={orbitRef}>
      <mesh
        ref={meshRef}
        rotation={[(data.axialTilt * Math.PI) / 180, 0, 0]}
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
        <sphereGeometry args={[radius, 32, 32]} />
        <meshStandardMaterial
          map={textures.map}
          bumpMap={textures.bumpMap}
          bumpScale={data.bumpScale || 0.03}
          color={hovered ? '#ffffff' : data.color}
          roughness={0.9}
          metalness={0.0}
        />
      </mesh>

      {(selected || hovered) && (
        <Billboard position={[0, radius + 0.25, 0]} scale={labelScale}>
          <Text3D fontSize={0.28} color="#ffffff" anchorX="center" anchorY="bottom" outlineWidth={0.015} outlineColor="#000000">
            {data.name}
          </Text3D>
        </Billboard>
      )}
    </group>
  );
}
