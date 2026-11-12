import { useRef, useState, useMemo, useEffect } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Billboard } from '@react-three/drei';
import * as THREE from 'three';
import type { BodyData } from './solarSystemData';
import { sim } from './simStore';
import {
  orbitalPosition,
  orbitalMeanMotionPerSecond,
  rotationSpeedPerSecond,
  deterministicPhase,
} from './orbitalMath';
import { SECONDS_PER_YEAR_AT_1X } from './solarSystemData';
import { Moon } from './Moon';
import { registerBody, unregisterBody } from './bodyRegistry';
import { Text3D } from '../../../three/Text3D';
import { useAr } from '../../../xr/ar/arTypes';
import { textureUrl } from '../../../three/assets';
import { useTextureSet } from '../../../three/textures';
import { useQuality } from '../../../three/quality';
import { haptic, isTap } from '../../../three/interaction';

interface PlanetProps {
  data: BodyData;
  scaleMode: 'visual' | 'true';
  showLabels: boolean;
  selected: boolean;
  onSelect: (id: string) => void;
}

type PlanetTextureKey = 'map' | 'bumpMap' | 'clouds' | 'ring';

export function Planet({
  data,
  scaleMode,
  showLabels,
  selected,
  onSelect,
}: PlanetProps) {
  // Names grow in AR, where the whole system can be just a metre wide.
  const { labelScale } = useAr();
  const orbitRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const cloudsRef = useRef<THREE.Mesh>(null);
  // Deterministic starting phase per body so the layout is the same on every
  // load (better for teachers, and it keeps demo screenshots reproducible).
  const meanAnomalyRef = useRef<number>(deterministicPhase(data.id));
  const [hovered, setHovered] = useState(false);
  const { sphereSegments } = useQuality();

  // Load all of this planet's textures in one call (keys depend only on the data).
  const urls = useMemo(() => {
    const set: Partial<Record<PlanetTextureKey, string>> = { map: textureUrl(data.texture) };
    if (data.bumpMap) set.bumpMap = textureUrl(data.bumpMap);
    if (data.hasClouds) set.clouds = textureUrl('earth_clouds.webp');
    if (data.rings) set.ring = textureUrl(data.rings.texture);
    return set as Record<PlanetTextureKey, string>;
  }, [data]);
  const textures = useTextureSet(urls, ['map', 'clouds', 'ring'], 8);

  const radius = scaleMode === 'true' ? data.trueRadius : data.visualRadius;
  const semiMajor = scaleMode === 'true' ? data.trueDistance : data.visualDistance;

  const meanMotion = orbitalMeanMotionPerSecond(
    data.orbitalPeriodYears,
    SECONDS_PER_YEAR_AT_1X,
  );
  const spinSpeed = rotationSpeedPerSecond(
    data.rotationPeriodHours,
    SECONDS_PER_YEAR_AT_1X,
  );

  // Reusable vector for orbit position (avoid allocations in frame loop).
  const pos = useMemo(() => ({ x: 0, z: 0 }), []);

  // Register this planet's orbit group so the fly-to camera can find it.
  useEffect(() => {
    if (orbitRef.current) registerBody(data.id, orbitRef.current);
    return () => unregisterBody(data.id);
  }, [data.id]);

  useFrame((_state, delta) => {
    // Advance the mean anomaly and place the planet on its elliptical orbit.
    meanAnomalyRef.current += meanMotion * sim.timeSpeed * delta;
    if (orbitRef.current) {
      orbitalPosition(meanAnomalyRef.current, semiMajor, data.eccentricity, pos);
      orbitRef.current.position.set(pos.x, 0, pos.z);
    }
    if (meshRef.current) {
      meshRef.current.rotation.y += spinSpeed * sim.timeSpeed * delta;
    }
    if (cloudsRef.current) {
      // Clouds drift a touch faster than the surface.
      cloudsRef.current.rotation.y += spinSpeed * sim.timeSpeed * delta * 1.15;
    }
  });

  const tiltRad = (data.axialTilt * Math.PI) / 180;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!isTap(e)) return; // the finger was rotating the camera, not tapping
    haptic();
    onSelect(data.id);
  };

  return (
    <group ref={orbitRef}>
      <group rotation={[tiltRad, 0, 0]}>
        <mesh
          ref={meshRef}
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
          <meshStandardMaterial
            map={textures.map}
            bumpMap={textures.bumpMap}
            bumpScale={data.bumpScale || 0.04}
            emissive={data.emissive ? data.color : '#000000'}
            emissiveIntensity={data.emissive ? 1 : 0}
            roughness={data.type === 'dwarf' || data.id === 'mercury' || data.id === 'mars' ? 1 : 0.7}
            metalness={0.0}
          />
        </mesh>

        {/* Earth cloud layer */}
        {textures.clouds && (
          <mesh ref={cloudsRef}>
            <sphereGeometry args={[radius * 1.015, 48, 48]} />
            <meshStandardMaterial
              map={textures.clouds}
              transparent
              opacity={0.55}
              depthWrite={false}
              roughness={1}
            />
          </mesh>
        )}

        {/* Soft atmosphere glow */}
        {data.atmosphereColor && (
          <mesh scale={[1.05, 1.05, 1.05]}>
            <sphereGeometry args={[radius, 32, 32]} />
            <meshBasicMaterial
              color={data.atmosphereColor}
              transparent
              opacity={0.08}
              side={THREE.BackSide}
              depthWrite={false}
            />
          </mesh>
        )}

        {/* Rings (Saturn, Uranus) */}
        {data.rings && textures.ring && (
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <ringGeometry args={[radius * data.rings.inner, radius * data.rings.outer, 128]} />
            <meshStandardMaterial
              map={textures.ring}
              color="#ffffff"
              side={THREE.DoubleSide}
              transparent
              opacity={data.rings.opacity ?? 0.9}
              depthWrite={false}
              roughness={0.9}
            />
          </mesh>
        )}
      </group>

      {/* Moons orbit this planet */}
      {data.moons?.map((moon) => (
        <Moon
          key={moon.id}
          data={moon}
          scaleMode={scaleMode}
          selected={false}
          onSelect={onSelect}
        />
      ))}

      {/* Label */}
      {(showLabels || hovered || selected) && (
        <Billboard position={[0, radius + 0.4, 0]} scale={labelScale}>
          <Text3D
            fontSize={Math.max(0.32, radius * 0.45)}
            color={selected ? '#ffe08a' : '#ffffff'}
            anchorX="center"
            anchorY="bottom"
            outlineWidth={0.02}
            outlineColor="#000000"
          >
            {data.name}
          </Text3D>
          <Text3D
            position={[0, -0.05, 0]}
            fontSize={Math.max(0.16, radius * 0.22)}
            color="#9bb3ff"
            anchorX="center"
            anchorY="top"
            outlineWidth={0.01}
            outlineColor="#000000"
          >
            {data.type === 'dwarf' ? 'dwarf planet' : data.type}
          </Text3D>
        </Billboard>
      )}
    </group>
  );
}
