import { OrbitControls } from '@react-three/drei';
import { HumanBodyModel } from './HumanBodyModel';
import { DEFAULT_LAYERS, ORGAN_SYSTEMS, type BodyLayers, type OrganSystemId } from './bodyData';
import { BottomSheet } from '../../ui/BottomSheet';
import { Chip } from '../../ui/controls';

const SYSTEM_COLORS: Record<OrganSystemId, string> = {
  circulatory: '#e03b3b',
  respiratory: '#f77f00',
  digestive: '#fcbf49',
  nervous: '#b46cf0',
  skeletal: '#e0e0e0',
  excretory: '#2ec4b6',
  endocrine: '#e76f51',
};

const SYSTEM_LAYERS: BodyLayers = { ...DEFAULT_LAYERS, skin: false, organs: true, skeleton: true };

/** 3D: organs of the chosen system light up; the rest dim to grey. */
export default function OrganSystems({ selectedSystem }: { selectedSystem: OrganSystemId | null }) {
  return (
    <group>
      <ambientLight intensity={0.5} />
      <directionalLight position={[5, 8, 5]} intensity={0.7} />
      <HumanBodyModel layers={SYSTEM_LAYERS} skinOpacity={0.1} highlightSystem={selectedSystem} />
      <OrbitControls enablePan enableZoom enableRotate minDistance={3} maxDistance={30} target={[0, 1, 0]} makeDefault regress />
    </group>
  );
}

interface OrganSystemsSheetProps {
  selectedSystem: OrganSystemId | null;
  onSelect: (id: OrganSystemId) => void;
}

export function OrganSystemsSheet({ selectedSystem, onSelect }: OrganSystemsSheetProps) {
  const system = ORGAN_SYSTEMS.find((s) => s.id === selectedSystem) ?? null;
  return (
    <BottomSheet title={system ? system.name : 'Organ systems'} subtitle="Pick a system to light up its organs">
      <div className="chip-row">
        {ORGAN_SYSTEMS.map((s) => (
          <Chip key={s.id} selected={s.id === selectedSystem} color={SYSTEM_COLORS[s.id]} onClick={() => onSelect(s.id)}>
            {s.name.replace(' System', '')}
          </Chip>
        ))}
      </div>
      {system && (
        <div className="sheet__section">
          <p>{system.description}</p>
          <ul className="facts" style={{ marginTop: 8 }}>
            {system.facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </div>
      )}
    </BottomSheet>
  );
}
