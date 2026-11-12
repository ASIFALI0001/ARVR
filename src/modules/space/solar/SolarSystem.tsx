import { Sun } from './Sun';
import { Planet } from './Planet';
import { OrbitLine } from './OrbitLine';
import { AsteroidBelt } from './AsteroidBelt';
import { PLANETS, SUN } from './solarSystemData';
import { useAr } from '../../../xr/ar/arTypes';

interface SolarSystemProps {
  scaleMode: 'visual' | 'true';
  showOrbits: boolean;
  showLabels: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function SolarSystem({
  scaleMode,
  showOrbits,
  showLabels,
  selectedId,
  onSelect,
}: SolarSystemProps) {
  // Over a bright real room the faint orbit lines would vanish.
  const { active: inAr } = useAr();
  return (
    <group>
      <Sun scaleMode={scaleMode} selected={selectedId === SUN.id} onSelect={onSelect} />

      {PLANETS.map((body) => {
        const semiMajor =
          scaleMode === 'true' ? body.trueDistance : body.visualDistance;
        return (
          <group key={body.id}>
            {showOrbits && body.type !== 'star' && (
              <OrbitLine
                semiMajorAxis={semiMajor}
                eccentricity={body.eccentricity}
                color={body.id === selectedId ? '#ffd966' : '#9bb3ff'}
                opacity={body.id === selectedId ? 0.6 : inAr ? 0.5 : 0.22}
              />
            )}
            <Planet
              data={body}
              scaleMode={scaleMode}
              showLabels={showLabels}
              selected={body.id === selectedId}
              onSelect={onSelect}
            />
          </group>
        );
      })}

      <AsteroidBelt scaleMode={scaleMode} />
    </group>
  );
}
