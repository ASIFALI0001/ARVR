import { useMemo } from 'react';
import * as THREE from 'three';
import { useDisposable } from '../../../three/dispose';

interface OrbitLineProps {
  semiMajorAxis: number; // a
  eccentricity: number; // e
  color?: string;
  opacity?: number;
}

// Draws an elliptical orbit with the Sun at one focus (origin).
// Parametric form: x = a(cos E - e), z = b sin E, where b = a*sqrt(1 - e^2).
// The geometry depends only on the orbit shape; colour/opacity changes (when a
// planet is selected) just update the material instead of rebuilding the line.
export function OrbitLine({
  semiMajorAxis,
  eccentricity,
  color = '#ffffff',
  opacity = 0.25,
}: OrbitLineProps) {
  const geometry = useMemo(() => {
    const a = Math.max(0.001, semiMajorAxis);
    const e = Math.min(0.95, Math.max(0, eccentricity));
    const b = a * Math.sqrt(1 - e * e);
    const segments = 256;
    const positions = new Float32Array(segments * 3);
    for (let i = 0; i < segments; i++) {
      const E = (i / segments) * Math.PI * 2;
      positions[i * 3] = a * (Math.cos(E) - e);
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = b * Math.sin(E);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return g;
  }, [semiMajorAxis, eccentricity]);
  useDisposable(geometry);

  return (
    <lineLoop geometry={geometry}>
      <lineBasicMaterial color={color} opacity={opacity} transparent />
    </lineLoop>
  );
}
