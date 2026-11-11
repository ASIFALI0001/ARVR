import { Sun } from './Sun';
import { Planet } from './Planet';
import { OrbitLine } from './OrbitLine';
import { AsteroidBelt } from './AsteroidBelt';
import { PLANETS, SUN } from './solarSystemData';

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
                opacity={body.id === selectedId ? 0.6 : 0.22}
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
