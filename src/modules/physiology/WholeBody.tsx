import { OrbitControls, Billboard } from '@react-three/drei';
import { HumanBodyModel } from './HumanBodyModel';
import type { BodyLayers, OrganDef } from './bodyData';
import { Text3D } from '../../three/Text3D';
import { BottomSheet } from '../../ui/BottomSheet';
import { Chip } from '../../ui/controls';

const LAYER_INFO: { key: keyof BodyLayers; name: string; color: string }[] = [
  { key: 'skin', name: 'Skin', color: '#e8c4a0' },
  { key: 'muscle', name: 'Muscle', color: '#d24a4a' },
  { key: 'skeleton', name: 'Skeleton', color: '#e0e0e0' },
  { key: 'organs', name: 'Organs', color: '#fcbf49' },
  { key: 'nerves', name: 'Nerves', color: '#ffd700' },
  { key: 'bloodVessels', name: 'Blood vessels', color: '#ff5a5a' },
];

interface WholeBodyProps {
  layers: BodyLayers;
  selectedOrgan: OrganDef | null;
  onSelectOrgan: (organ: OrganDef) => void;
}

/** 3D: the layered body. Tap an organ to select it. */
export default function WholeBody({ layers, selectedOrgan, onSelectOrgan }: WholeBodyProps) {
  return (
    <group>
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 8, 5]} intensity={0.8} />
      <directionalLight position={[-5, 4, -3]} intensity={0.3} color="#8899ff" />
      <HumanBodyModel
        layers={layers}
        skinOpacity={layers.organs || layers.muscle || layers.skeleton ? 0.15 : 0.85}
        onOrganClick={onSelectOrgan}
        selectedOrganId={selectedOrgan?.id ?? null}
      />
      {/* Selected organ label */}
      {selectedOrgan && (
        <Billboard position={[selectedOrgan.position[0], selectedOrgan.position[1] + 0.7, selectedOrgan.position[2]]}>
          <Text3D fontSize={0.25} color="#ffe08a" anchorX="center" anchorY="bottom" outlineWidth={0.02} outlineColor="#000000">
            {selectedOrgan.name}
          </Text3D>
        </Billboard>
      )}
      <OrbitControls enablePan enableZoom enableRotate minDistance={3} maxDistance={30} target={[0, 1, 0]} makeDefault regress />
    </group>
  );
}

interface WholeBodySheetProps {
  layers: BodyLayers;
  onToggleLayer: (key: keyof BodyLayers) => void;
  selectedOrgan: OrganDef | null;
  onCloseOrgan: () => void;
}

/** Panel: layer toggles (like the Unity app's toggle buttons) or the tapped organ's info. */
export function WholeBodySheet({ layers, onToggleLayer, selectedOrgan, onCloseOrgan }: WholeBodySheetProps) {
  if (selectedOrgan) {
    return (
      <BottomSheet key={selectedOrgan.id} title={selectedOrgan.name} subtitle="Organ" onClose={onCloseOrgan}>
        <p>{selectedOrgan.info}</p>
        <ul className="facts" style={{ marginTop: 8 }}>
          {selectedOrgan.facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      </BottomSheet>
    );
  }
  return (
    <BottomSheet key="layers" title="Body layers" subtitle="Switch layers on and off · tap an organ">
      <div className="chip-row">
        {LAYER_INFO.map((layer) => (
          <Chip key={layer.key} selected={layers[layer.key]} color={layer.color} onClick={() => onToggleLayer(layer.key)}>
            {layer.name}
          </Chip>
        ))}
      </div>
    </BottomSheet>
  );
}
